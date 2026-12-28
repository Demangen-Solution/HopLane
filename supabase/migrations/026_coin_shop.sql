-- Riders spend their coins on HopLane shirts, mugs and caps. The server holds the
-- balance, and a person packs each order by hand after looking at how the coins were earned.
-- Everything starts out of stock: nothing can be ordered until an admin sets the stock.
begin;
create table public.shop_items(id text primary key check(id~'^[a-z]{2,20}$'),name text not null,price int not null check(price between 1 and 1000000),stock int not null default 0 check(stock between 0 and 10000),sizes text[] not null default '{}',place int not null);
insert into public.shop_items(id,name,price,sizes,place) values('shirt','HopLane shirt',2500,'{S,M,L,XL}',1),('cap','HopLane cap',1500,'{}',2),('mug','HopLane mug',1000,'{}',3);
create table public.shop_orders(id uuid primary key default gen_random_uuid(),buyer_id uuid not null references public.profiles on delete cascade,item_id text not null references public.shop_items,size text,price int not null check(price>0),status text not null default 'placed' check(status in ('placed','sent','refused','cancelled')),
 -- Where to deliver. Cleared once it is no longer needed.
 name text check(char_length(name) between 2 and 100),phone text check(phone~'^[0-9+ -]{10,20}$'),address text check(char_length(address) between 10 and 400),created_at timestamptz not null default now(),closed_at timestamptz);
create unique index one_open_order on public.shop_orders(buyer_id) where status='placed';
create index shop_orders_recent on public.shop_orders(created_at desc);
create index shop_orders_buyer on public.shop_orders(buyer_id);
create index shop_orders_item on public.shop_orders(item_id);
alter table public.shop_items enable row level security;
alter table public.shop_orders enable row level security;
revoke all on public.shop_items,public.shop_orders from public,anon,authenticated;
create function public.coin_balance(p_user uuid) returns int language sql stable security definer set search_path='' as $$
 select (coalesce((select sum(points) from public.listed_trips where passenger_id=p_user),0)+coalesce((select sum(points) from public.reward_ledger where passenger_id=p_user and not is_demo),0)-coalesce((select sum(price) from public.shop_orders where buyer_id=p_user and status in ('placed','sent')),0))::int
$$;
create or replace function public.my_points() returns int language sql stable security definer set search_path='' as $$ select public.coin_balance(auth.uid()) $$;
create function public.shop_view() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'sign in required' using errcode='42501'; end if;
 return jsonb_build_object('coins',public.coin_balance(auth.uid()),
  'items',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'price',price,'inStock',stock>0,'sizes',sizes) order by place) from public.shop_items),
  'orders',coalesce((select jsonb_agg(to_jsonb(x)) from (select o.id,i.name as item,o.size,o.price,o.status,o.created_at from public.shop_orders o join public.shop_items i on i.id=o.item_id where o.buyer_id=auth.uid() order by o.created_at desc limit 20) x),'[]'));
end $$;
create function public.place_shop_order(p_item text,p_size text,p_price int,p_name text,p_phone text,p_address text) returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_item public.shop_items; v_id uuid; v_size text:=nullif(btrim(p_size),'');
begin
 if v_user is null or not exists(select 1 from public.profiles where id=v_user) then raise exception 'sign in required' using errcode='42501'; end if;
 if char_length(btrim(coalesce(p_name,''))) not between 2 and 100 or coalesce(btrim(p_phone),'') !~ '^[0-9+ -]{10,20}$' or char_length(btrim(coalesce(p_address,''))) not between 10 and 400 then raise exception 'delivery details required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shop:'||v_user::text,0));
 if exists(select 1 from public.shop_orders where buyer_id=v_user and status='placed') then raise exception 'order already open'; end if;
 select * into v_item from public.shop_items where id=p_item for update;
 if not found then raise exception 'item not found'; end if;
 if v_item.stock<1 then raise exception 'out of stock'; end if;
 -- The person agreed to the price on their screen, not to a later one.
 if v_item.price is distinct from p_price then raise exception 'price changed'; end if;
 if (cardinality(v_item.sizes)=0)<>(v_size is null) or v_size is not null and v_size<>all(v_item.sizes) then raise exception 'size required'; end if;
 if public.coin_balance(v_user)<v_item.price then raise exception 'not enough coins'; end if;
 update public.shop_items set stock=stock-1 where id=p_item;
 insert into public.shop_orders(buyer_id,item_id,size,price,name,phone,address) values(v_user,p_item,v_size,v_item.price,btrim(p_name),btrim(p_phone),btrim(p_address)) returning id into v_id;
 return v_id;
end $$;
-- Closing an order any way but "sent" gives the coins and the item back.
create function public.close_shop_order(p_id uuid,p_status text,p_buyer uuid) returns void language plpgsql security definer set search_path='' as $$
declare v_item text;
begin
 update public.shop_orders set status=p_status,closed_at=now(),name=case when p_status='sent' then name end,phone=case when p_status='sent' then phone end,address=case when p_status='sent' then address end where id=p_id and status='placed' and (p_buyer is null or buyer_id=p_buyer) returning item_id into v_item;
 if not found then raise exception 'open order not found'; end if;
 if p_status<>'sent' then update public.shop_items set stock=least(stock+1,10000) where id=v_item; end if;
end $$;
create function public.cancel_shop_order(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'sign in required' using errcode='42501'; end if;
 perform public.close_shop_order(p_id,'cancelled',auth.uid());
end $$;
create function public.admin_shop() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 return jsonb_build_object(
  'items',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'price',price,'stock',stock) order by place) from public.shop_items),
  -- How the coins were earned: many trips on few days, or always the same trip, deserves a closer look.
  'orders',coalesce((select jsonb_agg(to_jsonb(x)) from (select o.id,i.name as item,o.size,o.price,o.name,o.phone,o.address,o.created_at,t.trips,t.days,t.journeys
    from public.shop_orders o join public.shop_items i on i.id=o.item_id cross join lateral (select count(*)::int as trips,count(distinct (completed_at at time zone 'Asia/Karachi')::date)::int as days,count(distinct (origin,destination))::int as journeys from public.listed_trips where passenger_id=o.buyer_id and points>0) t
    where o.status='placed' order by o.created_at limit 50) x),'[]'),
  'open',(select count(*) from public.shop_orders where status='placed'),
  'sent',(select count(*) from public.shop_orders where status='sent'));
end $$;
create function public.admin_close_order(p_id uuid,p_sent boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 if p_sent is null then raise exception 'sent or refused required'; end if;
 perform public.close_shop_order(p_id,case when p_sent then 'sent' else 'refused' end,null);
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),case when p_sent then 'admin_send_order' else 'admin_refuse_order' end,p_id);
end $$;
create function public.admin_set_item(p_id text,p_price int,p_stock int) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 if p_price is null or p_stock is null then raise exception 'price and stock required'; end if;
 update public.shop_items set price=p_price,stock=p_stock where id=p_id;
 if not found then raise exception 'item not found'; end if;
 insert into public.audit_events(actor_id,action) values(auth.uid(),'admin_set_item_'||p_id);
end $$;
-- Once a day per person this also clears what is past its time, so no scheduled job is needed.
create or replace function public.mark_active() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid()) then raise exception 'sign in required' using errcode='42501'; end if;
 delete from public.active_days where day<(now() at time zone 'Asia/Karachi')::date-90;
 delete from public.bus_waits where started_at<now()-interval '90 days';
 update public.shop_orders set name=null,phone=null,address=null where address is not null and closed_at<now()-interval '30 days';
 insert into public.active_days(day,user_id) values((now() at time zone 'Asia/Karachi')::date,auth.uid()) on conflict do nothing;
end $$;
revoke all on function public.coin_balance(uuid),public.my_points(),public.shop_view(),public.place_shop_order(text,text,int,text,text,text),public.close_shop_order(uuid,text,uuid),public.cancel_shop_order(uuid),public.admin_shop(),public.admin_close_order(uuid,boolean),public.admin_set_item(text,int,int) from public,anon,authenticated;
grant execute on function public.my_points(),public.shop_view(),public.place_shop_order(text,text,int,text,text,text),public.cancel_shop_order(uuid),public.admin_shop(),public.admin_close_order(uuid,boolean),public.admin_set_item(text,int,int) to authenticated;
commit;

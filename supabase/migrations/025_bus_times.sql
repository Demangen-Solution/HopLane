-- When will the bus come? Nobody publishes times for the listed routes, so riders'
-- own taps answer: how long they waited, and where someone last got on.
-- A reader gets times and stop names, never who tapped.
begin;
create table public.bus_waits(id uuid primary key default gen_random_uuid(),rider_id uuid not null references public.profiles on delete cascade,route text not null check(char_length(route) between 1 and 80),towards text not null check(char_length(towards) between 1 and 120),stop text not null check(char_length(stop) between 1 and 120),started_at timestamptz not null default now(),boarded_at timestamptz,
 -- False when the rider only said that they got on, so there is no waiting time.
 waited boolean not null default true);
create index bus_waits_route on public.bus_waits(route,boarded_at desc) where boarded_at is not null;
create index bus_waits_rider on public.bus_waits(rider_id,started_at);
alter table public.bus_waits enable row level security;
revoke all on public.bus_waits from public,anon,authenticated;
-- Not callable from outside: one gate for both writes.
create function public.check_bus_wait(p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_user is null or not exists(select 1 from public.profiles where id=p_user) then raise exception 'sign in required' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('wait:'||p_user::text,0));
 if (select count(*) from public.bus_waits where rider_id=p_user and started_at>now()-interval '1 day')>=40 then raise exception 'daily wait limit'; end if;
end $$;
create function public.start_bus_wait(p_route text,p_towards text,p_stop text) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 perform public.check_bus_wait(auth.uid());
 -- One wait at a time: a new one gives up the old.
 delete from public.bus_waits where rider_id=auth.uid() and boarded_at is null;
 insert into public.bus_waits(rider_id,route,towards,stop) values(auth.uid(),p_route,p_towards,p_stop) returning id into v_id;
 return v_id;
end $$;
create function public.stop_bus_wait(p_wait uuid) returns void language sql security definer set search_path='' as $$
 delete from public.bus_waits where id=p_wait and rider_id=auth.uid() and boarded_at is null
$$;
create function public.board_bus(p_route text,p_towards text,p_stop text,p_wait uuid default null) returns void language plpgsql security definer set search_path='' as $$
begin
 -- A wait of more than two hours was forgotten, so only the boarding counts.
 update public.bus_waits set boarded_at=now(),waited=started_at>now()-interval '2 hours' where id=p_wait and rider_id=auth.uid() and boarded_at is null and route=p_route and stop=p_stop;
 if found then return; end if;
 perform public.check_bus_wait(auth.uid());
 insert into public.bus_waits(rider_id,route,towards,stop,boarded_at,waited) values(auth.uid(),p_route,p_towards,p_stop,now(),false);
end $$;
-- wait: the middle half of the waits riders reported in 60 days, from three riders or more
-- and at most five waits each. Within two hours of the present time of day if that is
-- enough, otherwise at any hour.
-- seen: where other riders got on in the last 90 minutes, in this direction.
create function public.bus_times(p_route text,p_towards text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_wait jsonb; v_hour numeric:=extract(epoch from (now() at time zone 'Asia/Karachi')::time)/3600;
begin
 if auth.uid() is null then raise exception 'sign in required' using errcode='42501'; end if;
 with recent as (
  select rider_id,extract(epoch from boarded_at-started_at)/60 as minutes,abs(extract(epoch from (started_at at time zone 'Asia/Karachi')::time)/3600-v_hour) as gap,started_at
  from public.bus_waits where route=p_route and waited and boarded_at>now()-interval '60 days'
 ), ranked as (
  select n.near,r.rider_id,r.minutes,row_number() over(partition by n.near,r.rider_id order by r.started_at desc) as nth
  from recent r cross join (values(true),(false)) n(near) where not n.near or least(r.gap,24-r.gap)<=2
 ), summed as (
  select near,count(distinct rider_id) as riders,percentile_cont(0.25) within group(order by minutes) as low,percentile_cont(0.75) within group(order by minutes) as high
  from ranked where nth<=5 group by near having count(distinct rider_id)>=3
 )
 select jsonb_build_object('low',floor(low)::int,'high',ceil(high)::int,'riders',riders,'near',near) into v_wait from summed order by near desc limit 1;
 return jsonb_build_object('wait',v_wait,'seen',coalesce((select jsonb_agg(jsonb_build_object('stop',s.stop,'seconds',s.seconds) order by s.seconds) from (
  select stop,min(extract(epoch from now()-boarded_at))::int as seconds from public.bus_waits
  where route=p_route and towards=p_towards and rider_id<>auth.uid() and boarded_at>now()-interval '90 minutes' group by stop order by 2 limit 30) s),'[]'));
end $$;
revoke all on function public.check_bus_wait(uuid),public.start_bus_wait(text,text,text),public.stop_bus_wait(uuid),public.board_bus(text,text,text,uuid),public.bus_times(text,text) from public,anon,authenticated;
grant execute on function public.start_bus_wait(text,text,text),public.stop_bus_wait(uuid),public.board_bus(text,text,text,uuid),public.bus_times(text,text) to authenticated;
commit;

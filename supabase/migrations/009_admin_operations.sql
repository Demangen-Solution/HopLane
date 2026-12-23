begin;
-- Routes are staged inactive; published schedules are never edited in-place.
-- External verification is the operator's responsibility; demo data is explicit.
alter table public.stops add column source_url text, add column verified_at timestamptz;

create function public.admin_create_route(p_name text,p_direction text,p_source text,p_verified_at timestamptz,p_demo boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 if p_demo is null or p_name is null or char_length(trim(p_name)) not between 1 and 100 or p_direction is null or char_length(trim(p_direction)) not between 1 and 100 then raise exception 'valid route details required';end if;
 if not p_demo and (p_source is null or p_source !~ '^https://[^[:space:]]+$' or p_verified_at is null or p_verified_at>now()) then raise exception 'verified source required';end if;
 insert into public.routes(name,direction,source_url,verified_at,is_demo,active) values(trim(p_name),trim(p_direction),p_source,p_verified_at,p_demo,false) returning id into v_id;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_create_route',v_id);
 return v_id;
end $$;

create function public.admin_create_stop(p_name text,p_lat double precision,p_lon double precision,p_source text,p_verified_at timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not public.is_admin() then raise exception 'forbidden';end if;
 if p_name is null or char_length(trim(p_name)) not between 1 and 100 or p_lat is null or p_lat not between -90 and 90 or p_lon is null or p_lon not between -180 and 180 then raise exception 'valid stop details required';end if;
 if (p_source is null) <> (p_verified_at is null) or p_source is not null and (p_source !~ '^https://[^[:space:]]+$' or p_verified_at>now()) then raise exception 'valid provenance required';end if;
 insert into public.stops(name,location,source_url,verified_at) values(trim(p_name),extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography,p_source,p_verified_at) returning id into v_id;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_create_stop',v_id);
 return v_id;
end $$;

create function public.admin_append_route_stop(p_route uuid,p_stop uuid,p_minutes int)
returns int language plpgsql security definer set search_path='' as $$
declare v_seq int; v_demo boolean;
begin
 if not public.is_admin() then raise exception 'forbidden';end if;
 select is_demo into v_demo from public.routes where id=p_route and not active for update;
 if not found then raise exception 'draft route required';end if;
 if not exists(select 1 from public.stops where id=p_stop and active and (v_demo or verified_at is not null and source_url is not null)) then raise exception 'eligible stop required';end if;
 select coalesce(max(sequence)+1,0) into v_seq from public.route_stops where route_id=p_route;
 if p_minutes is null or (v_seq=0 and p_minutes<>0) or (v_seq>0 and p_minutes not between 1 and 180) then raise exception 'first stop zero minutes; next stop 1 to 180';end if;
 insert into public.route_stops(route_id,stop_id,sequence,minutes_from_previous) values(p_route,p_stop,v_seq,p_minutes);
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_append_route_stop',p_route);
 return v_seq;
end $$;

create function public.admin_set_fare(p_route uuid,p_amount int,p_source text,p_verified_at timestamptz,p_estimate boolean)
returns void language plpgsql security definer set search_path='' as $$
declare v_demo boolean;
begin
 if not public.is_admin() then raise exception 'forbidden';end if;
 select is_demo into v_demo from public.routes where id=p_route and not active for update;
 if not found then raise exception 'draft route required';end if;
 if p_amount is null or p_amount not between 0 and 100000 or p_estimate is null then raise exception 'valid fare required';end if;
 if not v_demo and (p_source is null or p_source !~ '^https://[^[:space:]]+$' or p_verified_at is null or p_verified_at>now()) then raise exception 'verified fare source required';end if;
 insert into public.fare_rules(route_id,amount_pkr,source_url,verified_at,is_estimate) values(p_route,p_amount,p_source,p_verified_at,p_estimate) on conflict(route_id) do update set amount_pkr=excluded.amount_pkr,source_url=excluded.source_url,verified_at=excluded.verified_at,is_estimate=excluded.is_estimate;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_set_fare',p_route);
end $$;

create function public.admin_publish_route(p_route uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'forbidden';end if;
 perform 1 from public.routes where id=p_route and not active for update;
 if not found then raise exception 'draft route required';end if;
 if (select count(*) from public.route_stops where route_id=p_route)<2 or not exists(select 1 from public.fare_rules where route_id=p_route) then raise exception 'two stops and fare required';end if;
 update public.routes set active=true where id=p_route;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_publish_route',p_route);
end $$;

create function public.admin_register_bus(p_route uuid,p_label text,p_confirmed boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not public.is_admin() then raise exception 'forbidden';end if;
 if p_confirmed is distinct from true or p_label is null or char_length(trim(p_label)) not between 1 and 80 then raise exception 'bus verification confirmation required';end if;
 perform 1 from public.routes where id=p_route and active for update;
 if not found then raise exception 'published route required';end if;
 if exists(select 1 from public.vehicles where route_id=p_route and lower(label)=lower(trim(p_label)) and active) then raise exception 'bus label already registered on route';end if;
 insert into public.vehicles(route_id,label,verified) values(p_route,trim(p_label),true) returning id into v_id;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_register_bus',v_id);
 return v_id;
end $$;

revoke all on function public.admin_create_route(text,text,text,timestamptz,boolean),public.admin_create_stop(text,double precision,double precision,text,timestamptz),public.admin_append_route_stop(uuid,uuid,int),public.admin_set_fare(uuid,int,text,timestamptz,boolean),public.admin_publish_route(uuid),public.admin_register_bus(uuid,text,boolean) from public;
grant execute on function public.admin_create_route(text,text,text,timestamptz,boolean),public.admin_create_stop(text,double precision,double precision,text,timestamptz),public.admin_append_route_stop(uuid,uuid,int),public.admin_set_fare(uuid,int,text,timestamptz,boolean),public.admin_publish_route(uuid),public.admin_register_bus(uuid,text,boolean) to authenticated;
commit;

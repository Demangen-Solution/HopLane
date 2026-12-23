begin;
create table public.route_operating_rules(route_id uuid primary key references public.routes,from_local time not null,to_local time not null,days_of_week smallint[] not null,estimated_wait_minutes int not null check(estimated_wait_minutes between 0 and 120),source_url text not null,verified_at timestamptz not null,valid_until timestamptz not null,check(to_local>from_local),check(valid_until>verified_at));
alter table public.route_operating_rules enable row level security;revoke all on public.route_operating_rules from anon,authenticated;grant select on public.route_operating_rules to authenticated;
create policy service_rules_read on public.route_operating_rules for select to authenticated using(exists(select 1 from public.routes r where r.id=route_id and r.active) or public.is_admin());
create function public.set_route_operating_rules(p_route uuid,p_from time,p_to time,p_days smallint[],p_estimated_wait int,p_source text,p_verified timestamptz,p_valid_until timestamptz) returns void language plpgsql security definer set search_path='' as $$ begin
 if not public.is_admin() then raise exception 'forbidden';end if;
 if p_from is null or p_to is null or p_to<=p_from or p_days is null or cardinality(p_days) not between 1 and 7 or exists(select 1 from unnest(p_days) d where d is null or d not between 0 and 6) or p_estimated_wait is null or p_estimated_wait not between 0 and 120 or p_source is null or p_source not like 'https://%' or length(p_source)>500 or p_verified is null or p_verified>now() or p_valid_until is null or p_valid_until<=now() or p_valid_until>p_verified+interval '31 days' then raise exception 'verified schedule and explicit wait estimate required';end if;
 insert into public.route_operating_rules(route_id,from_local,to_local,days_of_week,estimated_wait_minutes,source_url,verified_at,valid_until) values(p_route,p_from,p_to,p_days,p_estimated_wait,p_source,p_verified,p_valid_until) on conflict(route_id) do update set from_local=excluded.from_local,to_local=excluded.to_local,days_of_week=excluded.days_of_week,estimated_wait_minutes=excluded.estimated_wait_minutes,source_url=excluded.source_url,verified_at=excluded.verified_at,valid_until=excluded.valid_until;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'set_route_operating_rules',p_route);
end $$;
-- Only publish verified active route patterns with usable timings, fare and fresh service rules.
-- Stop coordinates are explicit; no case of a guessed street route or fake schedule.
create function public.get_route_catalogue() returns jsonb language sql stable security definer set search_path='' as $$
 with eligible as (
  select r.id,r.name,r.direction,f.amount_pkr,f.is_estimate,o.estimated_wait_minutes,o.from_local,o.to_local,o.days_of_week,o.valid_until,o.verified_at
  from public.routes r join public.fare_rules f on f.route_id=r.id join public.route_operating_rules o on o.route_id=r.id
  where auth.uid() is not null and r.active and not r.is_demo and r.verified_at<=now() and r.source_url like 'https://%' and f.verified_at<=now() and f.source_url like 'https://%' and o.verified_at<=now() and o.valid_until>now()
   and extract(dow from now() at time zone 'Asia/Karachi')::smallint=any(o.days_of_week)
   and (now() at time zone 'Asia/Karachi')::time>=o.from_local and (now() at time zone 'Asia/Karachi')::time<o.to_local
   and (select count(*) from public.route_stops rs where rs.route_id=r.id)>=2
   and not exists(select 1 from public.route_stops rs join public.stops s on s.id=rs.stop_id where rs.route_id=r.id and (not s.active or s.verified_at is null or s.verified_at>now() or s.source_url is null or s.source_url not like 'https://%' or (rs.sequence>0 and rs.minutes_from_previous<=0)))
  order by r.id limit 100
 ), route_rows as (
  select e.*, (select jsonb_agg(rs.stop_id order by rs.sequence) from public.route_stops rs where rs.route_id=e.id) as stop_ids,
    (select jsonb_agg(rs.minutes_from_previous order by rs.sequence) from public.route_stops rs where rs.route_id=e.id and rs.sequence>(select min(sequence) from public.route_stops where route_id=e.id)) as segments
  from eligible e
 ), stop_rows as (
  select distinct s.id,s.name,extensions.st_y(s.location::extensions.geometry) lat,extensions.st_x(s.location::extensions.geometry) lon from public.stops s join public.route_stops rs on s.id=rs.stop_id join eligible e on e.id=rs.route_id where s.active and s.verified_at is not null and s.source_url is not null limit 5000
 ) select jsonb_build_object('fetchedAt',now(),'validUntil',(select min(valid_until) from eligible),'routes',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'direction',direction,'farePkr',amount_pkr,'fareIsEstimate',is_estimate,'waitMinutes',estimated_wait_minutes,'serviceEndsLocal',to_local,'stopIds',stop_ids,'segmentMinutes',segments)) from route_rows),'[]'::jsonb),'stops',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'lat',lat,'lon',lon)) from stop_rows),'[]'::jsonb));
$$;
revoke all on function public.set_route_operating_rules(uuid,time,time,smallint[],int,text,timestamptz,timestamptz),public.get_route_catalogue() from public;grant execute on function public.set_route_operating_rules(uuid,time,time,smallint[],int,text,timestamptz,timestamptz),public.get_route_catalogue() to authenticated;
-- Existing trip API is retained internally; clients must use a verified, currently operating catalogue.
alter function public.start_transit_trip(jsonb,jsonb,int,timestamptz,text,jsonb) rename to start_transit_trip_internal;
revoke all on function public.start_transit_trip_internal(jsonb,jsonb,int,timestamptz,text,jsonb) from authenticated,anon,public;
create function public.start_transit_trip(p_origin jsonb,p_destination jsonb,p_budget int,p_arrival_by timestamptz,p_comfort text,p_legs jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v_leg jsonb;v_catalogue jsonb;v_route jsonb;v_cost int:=0;
begin
 if auth.uid() is null or p_budget is null or p_budget<0 or p_arrival_by is null or p_arrival_by<=now() or jsonb_typeof(p_legs) is distinct from 'array' or jsonb_array_length(p_legs) not between 1 and 9 then raise exception 'invalid trip';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text,0));
 if exists(select 1 from public.trips where passenger_id=auth.uid() and status='active') then raise exception 'active trip exists; resume or cancel it first';end if;
 v_catalogue=public.get_route_catalogue();
 for v_leg in select value from jsonb_array_elements(p_legs) loop
  if v_leg->>'kind'='bus' then
   select value into v_route from jsonb_array_elements(v_catalogue->'routes') where value->>'id'=v_leg->>'route_id';
   if v_route is null or not (v_route->'stopIds' ? (v_leg->>'boarding_stop')) or not (v_route->'stopIds' ? (v_leg->>'alighting_stop')) then raise exception 'verified operating route required';end if;
   v_cost=v_cost+(v_route->>'farePkr')::int;
  end if;
 end loop;
 if v_cost>p_budget then raise exception 'trip exceeds budget';end if;
 return public.start_transit_trip_internal(p_origin,p_destination,p_budget,p_arrival_by,p_comfort,p_legs);
end $$;
revoke all on function public.start_transit_trip(jsonb,jsonb,int,timestamptz,text,jsonb) from public,anon;grant execute on function public.start_transit_trip(jsonb,jsonb,int,timestamptz,text,jsonb) to authenticated;
commit;

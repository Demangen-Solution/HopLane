-- Fixes found in the December 2026 audit. Bodies are otherwise unchanged from
-- the migrations that first defined them; replacing keeps existing grants.
begin;
-- 1. Service that runs past midnight: a closing time earlier than the opening
-- time ends on the next day, and days_of_week names the day service starts.
do $$ declare c text; begin
 select conname into strict c from pg_catalog.pg_constraint
 where conrelid='public.route_operating_rules'::regclass and contype='c'
   and pg_catalog.pg_get_constraintdef(oid) like '%to_local > from_local%';
 execute pg_catalog.format('alter table public.route_operating_rules drop constraint %I',c);
end $$;
alter table public.route_operating_rules add constraint service_window_not_empty check(to_local<>from_local);
create function public.route_in_service(p_from time,p_to time,p_days smallint[],p_at timestamptz)
returns boolean language sql immutable set search_path='' as $$
 select case when p_to>p_from then x.today=any(p_days) and x.t>=p_from and x.t<p_to
  else (x.today=any(p_days) and x.t>=p_from) or (((x.today+6)%7)::smallint=any(p_days) and x.t<p_to) end
 from (select extract(dow from p_at at time zone 'Asia/Karachi')::smallint today,(p_at at time zone 'Asia/Karachi')::time t) x
$$;
revoke all on function public.route_in_service(time,time,smallint[],timestamptz) from public,anon,authenticated;
create or replace function public.set_route_operating_rules(p_route uuid,p_from time,p_to time,p_days smallint[],p_estimated_wait int,p_source text,p_verified timestamptz,p_valid_until timestamptz) returns void language plpgsql security definer set search_path='' as $$ begin
 if not public.is_admin() then raise exception 'forbidden';end if;
 if p_from is null or p_to is null or p_to=p_from or p_days is null or cardinality(p_days) not between 1 and 7 or exists(select 1 from unnest(p_days) d where d is null or d not between 0 and 6) or p_estimated_wait is null or p_estimated_wait not between 0 and 120 or p_source is null or p_source not like 'https://%' or length(p_source)>500 or p_verified is null or p_verified>now() or p_valid_until is null or p_valid_until<=now() or p_valid_until>p_verified+interval '31 days' then raise exception 'verified schedule and explicit wait estimate required';end if;
 insert into public.route_operating_rules(route_id,from_local,to_local,days_of_week,estimated_wait_minutes,source_url,verified_at,valid_until) values(p_route,p_from,p_to,p_days,p_estimated_wait,p_source,p_verified,p_valid_until) on conflict(route_id) do update set from_local=excluded.from_local,to_local=excluded.to_local,days_of_week=excluded.days_of_week,estimated_wait_minutes=excluded.estimated_wait_minutes,source_url=excluded.source_url,verified_at=excluded.verified_at,valid_until=excluded.valid_until;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'set_route_operating_rules',p_route);
end $$;
create or replace function public.get_route_catalogue() returns jsonb language sql stable security definer set search_path='' as $$
 with eligible as (
  select r.id,r.name,r.direction,f.amount_pkr,f.is_estimate,o.estimated_wait_minutes,o.from_local,o.to_local,o.days_of_week,o.valid_until,o.verified_at
  from public.routes r join public.fare_rules f on f.route_id=r.id join public.route_operating_rules o on o.route_id=r.id
  where auth.uid() is not null and r.active and not r.is_demo and r.verified_at<=now() and r.source_url like 'https://%' and f.verified_at<=now() and f.source_url like 'https://%' and o.verified_at<=now() and o.valid_until>now()
   and public.route_in_service(o.from_local,o.to_local,o.days_of_week,now())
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
create or replace function public.get_bus_eta_context(p_trip uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare t public.trips%rowtype; l public.trip_legs%rowtype; route_rows jsonb; position_rows jsonb; stop_count int;
begin
 select * into t from public.trips where id=p_trip and passenger_id=auth.uid();
 if not found then raise exception 'owned trip required'; end if;
 if t.status<>'active' then return null;end if;
 select * into l from public.trip_legs where trip_id=t.id and status<>'complete' order by sequence limit 1;
 if not found or l.kind<>'bus' or l.status<>'pending' then return null;end if;
 if not exists(select 1 from public.routes r join public.route_operating_rules o on o.route_id=r.id
    where r.id=l.route_id and r.active and not r.is_demo and r.verified_at<=now()
      and r.source_url like 'https://%' and o.source_url like 'https://%' and o.verified_at<=now()
      and o.valid_until>now()
      and public.route_in_service(o.from_local,o.to_local,o.days_of_week,now())) then return null;end if;
 select count(*) into stop_count from public.route_stops where route_id=l.route_id;
 if stop_count<2 or stop_count>120 then return null;end if;
 if exists(select 1 from public.route_stops rs join public.stops s on s.id=rs.stop_id
 where rs.route_id=l.route_id and (not s.active or s.verified_at is null or s.verified_at>now() or s.source_url is null or s.source_url not like 'https://%' or (rs.sequence>(select min(sequence) from public.route_stops where route_id=l.route_id) and (rs.minutes_from_previous<=0 or rs.minutes_from_previous>120)))) then return null;end if;
 select jsonb_agg(jsonb_build_object('id',s.id,'sequence',rs.sequence,'lat',extensions.st_y(s.location::extensions.geometry),'lon',extensions.st_x(s.location::extensions.geometry),'minutesFromPrevious',rs.minutes_from_previous) order by rs.sequence)
 into route_rows from public.route_stops rs join public.stops s on s.id=rs.stop_id where rs.route_id=l.route_id;
 -- Cap the payload at the closest 100 eligible fresh fixes. This ranking is
 -- straight-line only and never claims that a bus is approaching.
 select coalesce(jsonb_agg(jsonb_build_object('vehicleId',q.id,'lat',q.lat,'lon',q.lon,'accuracy',q.accuracy_m,'observedAt',q.observed_at,'speedMps',q.speed_mps,'heading',q.heading)
 order by q.distance_m,q.id),'[]'::jsonb) into position_rows
 from (
   select v.id,p.lat,p.lon,p.accuracy_m,p.observed_at,p.speed_mps,p.heading,
     extensions.st_distance(extensions.st_setsrid(extensions.st_makepoint(p.lon,p.lat),4326)::extensions.geography,target.location) distance_m
   from public.vehicles v join public.shifts s on s.vehicle_id=v.id and s.ended_at is null and s.expires_at>now()
   join public.driver_assignments a on a.vehicle_id=v.id and a.driver_id=s.driver_id and a.active
   join public.profiles dp on dp.id=s.driver_id and dp.role='driver'
   join public.vehicle_positions p on p.vehicle_id=v.id and p.route_id=v.route_id and p.observed_at>=s.starts_at
   join public.stops target on target.id=l.boarding_stop and target.active
   where v.route_id=l.route_id and v.verified and v.active and p.accuracy_m between 0 and 35
   and p.observed_at between now()-interval '30 seconds' and now()+interval '2 seconds'
   order by distance_m,v.id limit 100
 ) q;
 return jsonb_build_object('tripId',t.id,'ownerId',t.passenger_id,'legId',l.id,'targetStopId',l.boarding_stop,'checkedAt',now(),'stops',route_rows,'vehicles',position_rows);
end $$;
-- 2. A second open shift gets a clear reason instead of a raw unique violation.
create or replace function public.start_bus_shift(p_vehicle uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare v_shift uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.driver_assignments a join public.profiles p on p.id=a.driver_id join public.vehicles v on v.id=a.vehicle_id where a.driver_id=auth.uid() and p.role='driver' and a.vehicle_id=p_vehicle and a.active and v.verified and v.active) then raise exception 'assignment required'; end if;
 -- Serialize by vehicle. No two simultaneous active shifts can represent one bus.
 perform 1 from public.vehicles where id=p_vehicle for update;
 update public.shifts set ended_at=now() where ended_at is null and expires_at<=now() and (vehicle_id=p_vehicle or driver_id=auth.uid());
 select id into v_shift from public.shifts where driver_id=auth.uid() and vehicle_id=p_vehicle and ended_at is null and expires_at>now();if found then return v_shift; end if;
 if exists(select 1 from public.shifts where ended_at is null and (vehicle_id=p_vehicle or driver_id=auth.uid())) then raise exception 'already on shift'; end if;
 insert into public.shifts(driver_id,vehicle_id,expires_at) values(auth.uid(),p_vehicle,now()+interval '12 hours') returning id into v_shift;
 delete from public.vehicle_positions where vehicle_id=p_vehicle;
 return v_shift;
end $$;
-- 3. Cancelling a trip also closes its unfinished legs.
create or replace function public.cancel_transit_trip(p_trip uuid) returns void language plpgsql security definer set search_path='' as $$ begin
 update public.trips set status='cancelled' where id=p_trip and passenger_id=auth.uid() and status in ('active','planned');if not found then raise exception 'invalid or already finished trip';end if;
 update public.waiting_intents set state='cancelled' where trip_id=p_trip and passenger_id=auth.uid() and state='waiting';
 update public.trip_legs set status='cancelled' where trip_id=p_trip and status in ('pending','active');
end $$;
-- 4. Same-place guidance is refused whatever the spacing or case, and
-- publishing and withdrawing are recorded like every other admin action.
create or replace function public.publish_shared_guidance(p_origin text,p_destination text,p_legs jsonb,p_source_url text,p_expires_at timestamptz,p_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 if p_origin is null or p_destination is null or lower(trim(p_origin))=lower(trim(p_destination)) or p_source_url is null
 or p_expires_at is null or p_expires_at<=now() or p_expires_at>now()+interval '90 days'
 or not public.valid_shared_guidance(trim(p_origin),trim(p_destination),p_legs) then raise exception 'invalid guidance'; end if;
 if p_id is null then
  insert into public.shared_transport_journeys(origin,destination,legs,source_url,verified_at,expires_at,active)
  values(trim(p_origin),trim(p_destination),p_legs,p_source_url,now(),p_expires_at,true) returning id into result;
 else
  update public.shared_transport_journeys set origin=trim(p_origin), destination=trim(p_destination),legs=p_legs,source_url=p_source_url,verified_at=now(),expires_at=p_expires_at,active=true where id=p_id returning id into result;
  if result is null then raise exception 'unknown guidance'; end if;
 end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'publish_shared_guidance',result);
 return result;
end $$;
create or replace function public.unpublish_shared_guidance(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 update public.shared_transport_journeys set active=false where id=p_id;
 if not found then raise exception 'unknown guidance'; end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'unpublish_shared_guidance',p_id);
end $$;
commit;

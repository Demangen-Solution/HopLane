-- Smart Stop belongs to the first unfinished leg, never a future transfer.
-- Lock the parent trip first, matching trip progression/cancellation lock order.
begin;
create or replace function public.mark_waiting(p_leg uuid,p_vehicle uuid,p_lat double precision,p_lon double precision,p_accuracy real)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_trip uuid;v_route uuid;v_stop uuid;v_id uuid;v_point extensions.geography;v_current uuid;
begin
 if p_accuracy is null or p_accuracy not between 0 and 60 or p_lat is null or p_lat not between -90 and 90 or p_lon is null or p_lon not between -180 and 180 then raise exception 'accurate location required';end if;
 select t.id into v_trip from public.trips t join public.trip_legs l on l.trip_id=t.id
 where l.id=p_leg and t.passenger_id=auth.uid() and t.status='active' for update of t;
 if not found then raise exception 'active passenger leg required';end if;
 select id into v_current from public.trip_legs where trip_id=v_trip and status<>'complete' order by sequence limit 1;
 if v_current is distinct from p_leg then raise exception 'current bus leg required';end if;
 select route_id,boarding_stop into v_route,v_stop from public.trip_legs where id=p_leg and trip_id=v_trip and kind='bus' and status in ('pending','active') for update;
 if not found then raise exception 'active passenger leg required';end if;
 select location into v_point from public.stops where id=v_stop and active;
 if v_point is null or not extensions.st_dwithin(v_point,extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography,150) then raise exception 'not near authorized stop';end if;
 if p_vehicle is not null and not exists(select 1 from public.vehicles v join public.shifts s on s.vehicle_id=v.id where v.id=p_vehicle and v.verified and v.active and v.route_id=v_route and s.ended_at is null and s.expires_at>now()) then raise exception 'vehicle does not serve this direction';end if;
 if exists(select 1 from public.waiting_intents where leg_id=p_leg and passenger_id=auth.uid() and state='boarded') then raise exception 'already boarded';end if;
 update public.waiting_intents set state='expired' where leg_id=p_leg and passenger_id=auth.uid() and state='waiting' and expires_at<=now();
 insert into public.waiting_intents(trip_id,leg_id,passenger_id,route_id,stop_id,vehicle_id,expires_at) values(v_trip,p_leg,auth.uid(),v_route,v_stop,p_vehicle,now()+interval '15 minutes') on conflict(passenger_id,leg_id) where state='waiting' do update set vehicle_id=excluded.vehicle_id,expires_at=excluded.expires_at returning id into v_id;
 return v_id;
end $$;
create or replace function public.confirm_bus_boarding(p_leg uuid,p_vehicle uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_wait public.waiting_intents%rowtype;v_trip uuid;v_current uuid;v_status public.trip_status;
begin
 select t.id,t.status into v_trip,v_status from public.trips t join public.trip_legs l on l.trip_id=t.id
 where l.id=p_leg and t.passenger_id=auth.uid() for update of t;
 if not found then return false;end if;
 -- Already-confirmed requests remain idempotent without changing finished legs.
 if exists(select 1 from public.waiting_intents where leg_id=p_leg and passenger_id=auth.uid() and state='boarded' and vehicle_id=p_vehicle) then return true;end if;
 if v_status<>'active' then return false;end if;
 select id into v_current from public.trip_legs where trip_id=v_trip and status<>'complete' order by sequence limit 1;
 if v_current is distinct from p_leg then raise exception 'current bus leg required';end if;
 perform 1 from public.trip_legs where id=p_leg and trip_id=v_trip and kind='bus' and status in ('pending','active') for update;
 if not found then return false;end if;
 select w.* into v_wait from public.waiting_intents w where w.leg_id=p_leg and w.trip_id=v_trip and w.passenger_id=auth.uid() and w.state='waiting' and w.expires_at>now() for update;
 if not found then return false;end if;
 if v_wait.vehicle_id is not null and v_wait.vehicle_id<>p_vehicle then raise exception 'different bus selected';end if;
 if not exists(select 1 from public.vehicles v join public.shifts s on s.vehicle_id=v.id where v.id=p_vehicle and v.route_id=v_wait.route_id and v.verified and v.active and s.ended_at is null and s.expires_at>now()) then raise exception 'wrong or unavailable bus';end if;
 update public.waiting_intents set state='boarded',vehicle_id=p_vehicle where id=v_wait.id;
 update public.trip_legs set status='active' where id=p_leg;
 return true;
end $$;
-- Existing invalid future waits (from an older client) do not notify drivers.
create or replace function public.driver_waiting_count(p_shift uuid,p_stop uuid)
returns bigint language plpgsql stable security definer set search_path='' as $$
declare v_route uuid;v_vehicle uuid;
begin
 select v.route_id,v.id into v_route,v_vehicle from public.shifts s join public.vehicles v on v.id=s.vehicle_id join public.driver_assignments a on a.vehicle_id=v.id and a.driver_id=s.driver_id where s.id=p_shift and s.driver_id=auth.uid() and s.ended_at is null and s.expires_at>now() and v.active and v.verified and a.active;
 if not found or not exists(select 1 from public.route_stops where route_id=v_route and stop_id=p_stop) then raise exception 'active route shift required';end if;
 return (select count(distinct w.passenger_id) from public.waiting_intents w join public.trips t on t.id=w.trip_id
 where w.route_id=v_route and w.stop_id=p_stop and w.state='waiting' and w.expires_at>now() and (w.vehicle_id is null or w.vehicle_id=v_vehicle)
 and t.status='active' and t.passenger_id=w.passenger_id and w.leg_id=(select l.id from public.trip_legs l where l.trip_id=t.id and l.status<>'complete' order by l.sequence limit 1));
end $$;
revoke all on function public.mark_waiting(uuid,uuid,double precision,double precision,real),public.confirm_bus_boarding(uuid,uuid),public.driver_waiting_count(uuid,uuid) from public,anon;
grant execute on function public.mark_waiting(uuid,uuid,double precision,double precision,real),public.confirm_bus_boarding(uuid,uuid),public.driver_waiting_count(uuid,uuid) to authenticated;
commit;

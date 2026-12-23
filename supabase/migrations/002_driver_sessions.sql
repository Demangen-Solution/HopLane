begin;
-- Admin only; verified identity and vehicle must be reviewed outside this RPC.
create function public.assign_verified_driver(p_driver uuid,p_vehicle uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'forbidden'; end if;
 if not exists(select 1 from public.vehicles where id=p_vehicle and verified and active) then raise exception 'vehicle unavailable'; end if;
 update public.profiles set role='driver' where id=p_driver and role<>'admin'; if not found then raise exception 'driver not found or admin'; end if;
 insert into public.driver_assignments(driver_id,vehicle_id,active) values(p_driver,p_vehicle,true) on conflict(driver_id,vehicle_id) do update set active=true;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'assign_driver',p_vehicle);
end $$;
create function public.start_bus_shift(p_vehicle uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare v_shift uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.driver_assignments a join public.profiles p on p.id=a.driver_id join public.vehicles v on v.id=a.vehicle_id where a.driver_id=auth.uid() and p.role='driver' and a.vehicle_id=p_vehicle and a.active and v.verified and v.active) then raise exception 'assignment required'; end if;
 -- Serialize by vehicle. No two simultaneous active shifts can represent one bus.
 perform 1 from public.vehicles where id=p_vehicle for update;
 update public.shifts set ended_at=now() where ended_at is null and expires_at<=now() and (vehicle_id=p_vehicle or driver_id=auth.uid());
 select id into v_shift from public.shifts where driver_id=auth.uid() and vehicle_id=p_vehicle and ended_at is null and expires_at>now();if found then return v_shift; end if;
 insert into public.shifts(driver_id,vehicle_id,expires_at) values(auth.uid(),p_vehicle,now()+interval '12 hours') returning id into v_shift;
 delete from public.vehicle_positions where vehicle_id=p_vehicle;
 return v_shift;
end $$;
create function public.stop_bus_shift(p_shift uuid) returns void language plpgsql security definer set search_path='' as $$
declare v_vehicle uuid;
begin
 select vehicle_id into v_vehicle from public.shifts where id=p_shift and driver_id=auth.uid() for update;
 if not found then raise exception 'forbidden';end if;
 update public.shifts set ended_at=coalesce(ended_at,now()) where id=p_shift;
 if not exists(select 1 from public.shifts where vehicle_id=v_vehicle and ended_at is null and expires_at>now()) then delete from public.vehicle_positions where vehicle_id=v_vehicle; end if;
end $$;
create function public.publish_vehicle_position(p_shift uuid,p_lat double precision,p_lon double precision,p_accuracy real,p_speed real,p_heading real,p_observed timestamptz) returns boolean language plpgsql security definer set search_path='' as $$
declare v_vehicle uuid; v_route uuid;
begin
 if p_lat is null or p_lat not between -90 and 90 or p_lon is null or p_lon not between -180 and 180 or p_accuracy is null or p_accuracy not between 0 and 60 or p_speed is not null and p_speed not between 0 and 45 or p_heading is not null and p_heading not between 0 and 359.999 or p_observed is null or p_observed>now()+interval '5 seconds' or p_observed<now()-interval '60 seconds' then raise exception 'invalid or stale position';end if;
 select s.vehicle_id,v.route_id into v_vehicle,v_route from public.shifts s join public.vehicles v on v.id=s.vehicle_id join public.driver_assignments a on a.vehicle_id=v.id and a.driver_id=s.driver_id where s.id=p_shift and s.driver_id=auth.uid() and s.ended_at is null and s.expires_at>now() and v.verified and v.active and a.active for update of s;
 if not found then raise exception 'active assigned shift required';end if;
 insert into public.vehicle_positions(vehicle_id,route_id,lat,lon,accuracy_m,speed_mps,heading,observed_at,received_at) values(v_vehicle,v_route,p_lat,p_lon,p_accuracy,p_speed,p_heading,p_observed,now()) on conflict(vehicle_id) do update set lat=excluded.lat,lon=excluded.lon,accuracy_m=excluded.accuracy_m,speed_mps=excluded.speed_mps,heading=excluded.heading,observed_at=excluded.observed_at,received_at=excluded.received_at,route_id=excluded.route_id where public.vehicle_positions.observed_at<excluded.observed_at;
 return found;
end $$;
revoke all on function public.assign_verified_driver(uuid,uuid),public.start_bus_shift(uuid),public.stop_bus_shift(uuid),public.publish_vehicle_position(uuid,double precision,double precision,real,real,real,timestamptz) from public;
grant execute on function public.assign_verified_driver(uuid,uuid),public.start_bus_shift(uuid),public.stop_bus_shift(uuid),public.publish_vehicle_position(uuid,double precision,double precision,real,real,real,timestamptz) to authenticated;
commit;

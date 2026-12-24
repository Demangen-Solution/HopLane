-- Do not expose the last GPS fix after the driver's active, verified assignment ends.
-- Retain stale fix visibility while the lease remains live for offline labeling.
begin;
create function public.vehicle_position_shift_active(p_vehicle uuid,p_route uuid,p_observed timestamptz)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
   select 1 from public.shifts s
   join public.vehicles v on v.id=s.vehicle_id and v.active and v.verified and v.route_id=p_route
   join public.driver_assignments a on a.driver_id=s.driver_id and a.vehicle_id=v.id and a.active
   join public.profiles p on p.id=s.driver_id and p.role='driver'
   where s.vehicle_id=p_vehicle and s.ended_at is null and s.expires_at>now()
     and p_observed>=s.starts_at
 )
$$;
revoke all on function public.vehicle_position_shift_active(uuid,uuid,timestamptz) from public,anon;
grant execute on function public.vehicle_position_shift_active(uuid,uuid,timestamptz) to authenticated;
drop policy positions_read on public.vehicle_positions;
create policy positions_read on public.vehicle_positions for select to authenticated
using(public.vehicle_position_shift_active(vehicle_id,route_id,observed_at));
commit;

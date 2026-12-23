begin;
-- Verified stop-order estimates only: this is not a road-routing or traffic API.
-- No raw passenger location, driver identity, or vehicles on unrelated routes.
create function public.get_bus_eta_context(p_trip uuid) returns jsonb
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
      and extract(dow from now() at time zone 'Asia/Karachi')::smallint=any(o.days_of_week)
      and (now() at time zone 'Asia/Karachi')::time>=o.from_local and (now() at time zone 'Asia/Karachi')::time<o.to_local) then return null;end if;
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
revoke all on function public.get_bus_eta_context(uuid) from public,anon;
grant execute on function public.get_bus_eta_context(uuid) to authenticated;
commit;

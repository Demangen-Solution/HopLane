begin;
-- Automatic next stop from the current assigned bus GPS and verified ordered
-- stop chords. No road geometry or passenger identities are exposed.
create function public.get_driver_upcoming_stop(p_shift uuid,p_manual_stop uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare route uuid; v_vehicle uuid; started timestamptz; p public.vehicle_positions%rowtype;
 v_stop_id uuid; v_stop_name text; cnt bigint; n int; candidate record; payload jsonb;
begin
 select v.route_id,v.id,s.starts_at into route,v_vehicle,started from public.shifts s
 join public.vehicles v on v.id=s.vehicle_id and v.active and v.verified
 join public.driver_assignments a on a.driver_id=s.driver_id and a.vehicle_id=v.id and a.active
 join public.profiles d on d.id=s.driver_id and d.role='driver'
 join public.routes r on r.id=v.route_id and r.active and not r.is_demo and r.verified_at<=now() and r.source_url like 'https://%'
 where s.id=p_shift and s.driver_id=auth.uid() and s.ended_at is null and s.expires_at>now();
 if not found then raise exception 'active verified assigned shift required'; end if;
 payload:=jsonb_build_object('shiftId',p_shift,'checkedAt',now(),'mode','uncertain','stopId',null,'stopName',null,'count',null,'observedAt',null);
 select * into p from public.vehicle_positions where vehicle_id=v_vehicle and route_id=route and observed_at>=started and observed_at between now()-interval '30 seconds' and now()+interval '2 seconds' and accuracy_m between 0 and 35;
 if not found then return payload;end if;
 payload:=payload||jsonb_build_object('observedAt',p.observed_at);
 select count(*) into n from public.route_stops where route_id=route;
 if n<2 or n>120 or exists(select 1 from public.route_stops rs join public.stops s on s.id=rs.stop_id
 where rs.route_id=route and (not s.active or s.verified_at is null or s.verified_at>now() or s.source_url is null or s.source_url not like 'https://%')) then return payload;end if;
 if p.speed_mps is null then return payload;end if;
 if p.speed_mps<=0.5 then
   payload:=payload||jsonb_build_object('mode','parked');
   if p_manual_stop is not null then
    select s.id,s.name into v_stop_id,v_stop_name from public.route_stops rs join public.stops s on s.id=rs.stop_id where rs.route_id=route and s.id=p_manual_stop and extensions.st_dwithin(s.location,extensions.st_setsrid(extensions.st_makepoint(p.lon,p.lat),4326)::extensions.geography,300);
    if not found then return payload;end if;
    cnt:=public.driver_waiting_count(p_shift,v_stop_id);
    return payload||jsonb_build_object('stopId',v_stop_id,'stopName',v_stop_name,'count',cnt);
   end if;
   return payload;
 end if;
 -- Ignore any manual selection immediately once evidence shows motion.
 if p.speed_mps<1.5 or p.speed_mps>30 or p.heading is null or p.heading<0 or p.heading>=360 then return payload;end if;
 with points as (
  select rs.sequence,s.id,s.name,
   (extensions.st_x(s.location::extensions.geometry)-p.lon)*pi()/180*6371000*cos(p.lat*pi()/180) x,
   (extensions.st_y(s.location::extensions.geometry)-p.lat)*pi()/180*6371000 y
  from public.route_stops rs join public.stops s on s.id=rs.stop_id where rs.route_id=route
 ), seg as (
  select x,y,lead(x) over w - x dx,lead(y) over w - y dy,lead(id) over w stop_id,lead(name) over w stop_name from points window w as (order by sequence)
 ), lengths as (
  select *,sqrt(dx*dx+dy*dy) len from seg where stop_id is not null
 ), projected as (
  select *, -(x*dx+y*dy)/nullif(len*len,0) fraction from lengths
 ), offsets as (
  select *, sqrt(power(x+greatest(0,least(1,fraction))*dx,2)+power(y+greatest(0,least(1,fraction))*dy,2)) offset_m,
    mod((degrees(atan2(dx,dy))+360)::numeric,360)::double precision bearing from projected
 ), valid as (
  select * from offsets where len between 25 and 3500 and fraction between 0 and 1 and offset_m<=greatest(50,p.accuracy_m+25)
 )
 select v.stop_id,v.stop_name,v.bearing,v.offset_m,
   (select count(*) from valid) possible_count,
   (select count(*) from offsets o where o.offset_m<=v.offset_m+greatest(20,p.accuracy_m)) ambiguity_count,
   (select count(*) from lengths where len<25 or len>3500 or len is null) invalid_segments
 into candidate from valid v order by v.offset_m,v.stop_id limit 1;
 if not found or candidate.possible_count<>1 or candidate.ambiguity_count<>1 or candidate.invalid_segments<>0 then return payload;end if;
 if abs(mod((p.heading-candidate.bearing+540)::numeric,360)-180)>45 then return payload;end if;
 v_stop_id:=candidate.stop_id; v_stop_name:=candidate.stop_name;
 cnt:=public.driver_waiting_count(p_shift,v_stop_id);
 return payload||jsonb_build_object('mode','automatic','stopId',v_stop_id,'stopName',v_stop_name,'count',cnt);
end $$;
revoke all on function public.get_driver_upcoming_stop(uuid,uuid) from public,anon;
grant execute on function public.get_driver_upcoming_stop(uuid,uuid) to authenticated;
commit;

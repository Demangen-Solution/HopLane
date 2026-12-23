begin;
-- Only the authenticated trip owner gets this trip and currently assigned buses.
-- No passenger location history, driver identity, or other passengers' records.
create function public.get_active_trip_context(p_trip uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare t public.trips%rowtype; l public.trip_legs%rowtype; target jsonb; context jsonb; bus_rows jsonb; wait_row jsonb;
begin
 select * into t from public.trips where id=p_trip and passenger_id=auth.uid();
 if not found then raise exception 'owned trip required'; end if;
 if exists(select 1 from public.trip_legs tl join public.routes r on r.id=tl.route_id
   where tl.trip_id=t.id and (r.is_demo or r.verified_at is null or r.source_url is null))
   then raise exception 'verified production trip required'; end if;
 select * into l from public.trip_legs where trip_id=t.id and status<>'complete' order by sequence limit 1;
 if found and t.status='active' then
  if l.kind='bus' then
   select jsonb_build_object('name',s.name,'lat',extensions.st_y(s.location::extensions.geometry),'lon',extensions.st_x(s.location::extensions.geometry))
    into target from public.stops s where s.id=case when l.status='active' then l.alighting_stop else l.boarding_stop end and s.active;
   select jsonb_build_object('routeName',r.name,'direction',r.direction,'board',b.name,'alight',a.name)
    into context from public.routes r join public.stops b on b.id=l.boarding_stop join public.stops a on a.id=l.alighting_stop where r.id=l.route_id and r.active and a.active and b.active;
   if context is null or target is null then raise exception 'route or stop unavailable'; end if;
   select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'label',v.label,
    'position',case when p.vehicle_id is not null then jsonb_build_object('lat',p.lat,'lon',p.lon,'accuracy',p.accuracy_m,'observedAt',p.observed_at) else null end)
    order by v.label,v.id),'[]'::jsonb) into bus_rows
    from public.vehicles v join public.shifts s on s.vehicle_id=v.id and s.ended_at is null and s.expires_at>now()
    join public.driver_assignments a on a.vehicle_id=v.id and a.driver_id=s.driver_id and a.active
    left join public.vehicle_positions p on p.vehicle_id=v.id and p.route_id=v.route_id and p.observed_at>=s.starts_at
    where v.route_id=l.route_id and v.active and v.verified;
   select jsonb_build_object('vehicleId',w.vehicle_id,'state',w.state,'expiresAt',w.expires_at)
    into wait_row from public.waiting_intents w where w.trip_id=t.id and w.leg_id=l.id and w.passenger_id=auth.uid()
    and (w.state='boarded' or (w.state='waiting' and w.expires_at>now())) order by w.created_at desc limit 1;
  else
   select jsonb_build_object('name',s.name,'lat',extensions.st_y(s.location::extensions.geometry),'lon',extensions.st_x(s.location::extensions.geometry)) into target
    from (select n.boarding_stop from public.trip_legs n where n.trip_id=t.id and n.sequence>l.sequence and n.kind='bus' order by n.sequence limit 1) n join public.stops s on s.id=n.boarding_stop and s.active;
   if target is null and exists(select 1 from public.trip_legs n where n.trip_id=t.id and n.sequence>l.sequence and n.kind='bus') then raise exception 'upcoming stop unavailable';end if;
   if target is null then target:=jsonb_build_object('name','Confirmed destination','lat',t.destination->'lat','lon',t.destination->'lon');end if;
  end if;
 end if;
 return jsonb_build_object('tripId',t.id,'ownerId',t.passenger_id,'status',t.status,'checkedAt',now(),
 'legs',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'kind',x.kind,'status',x.status,'sequence',x.sequence,
 'label',case when x.kind='walk' then 'Walk' else coalesce(r.name,'Bus')||' · '||coalesce(b.name,'Stop')||' → '||coalesce(a.name,'Stop') end) order by x.sequence),'[]'::jsonb)
 from public.trip_legs x left join public.routes r on r.id=x.route_id left join public.stops b on b.id=x.boarding_stop left join public.stops a on a.id=x.alighting_stop where x.trip_id=t.id),
 'current',case when l.id is not null and t.status='active' then jsonb_build_object('legId',l.id,'target',target,'bus',context,'vehicles',coalesce(bus_rows,'[]'::jsonb),'waiting',wait_row) else null end,
 'reward',(select jsonb_build_object('points',points,'isDemo',is_demo) from public.reward_ledger where trip_id=t.id and passenger_id=auth.uid()));
end $$;
revoke all on function public.get_active_trip_context(uuid) from public,anon;
grant execute on function public.get_active_trip_context(uuid) to authenticated;
commit;

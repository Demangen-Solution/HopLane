-- Lets an admin see the live routes, buses and drivers in one list, and undo or retire them.
-- A published route is not edited in place: it is taken offline first, and only when no trip uses it.
begin;
create function public.admin_fleet() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 return jsonb_build_object(
  'routes',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'direction',r.direction,'active',r.active,'demo',r.is_demo,
    'fare',(select amount_pkr from public.fare_rules f where f.route_id=r.id),
    'stops',coalesce((select jsonb_agg(jsonb_build_object('name',s.name,'minutes',rs.minutes_from_previous) order by rs.sequence) from public.route_stops rs join public.stops s on s.id=rs.stop_id where rs.route_id=r.id),'[]'),
    'buses',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'label',v.label,'active',v.active,
      'onShift',exists(select 1 from public.shifts h where h.vehicle_id=v.id and h.ended_at is null and h.expires_at>now()),
      'drivers',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name) order by p.display_name) from public.driver_assignments a join public.profiles p on p.id=a.driver_id where a.vehicle_id=v.id and a.active),'[]')) order by v.active desc,v.label) from public.vehicles v where v.route_id=r.id),'[]')) order by r.active desc,r.name,r.direction) from public.routes r),'[]'),
  'stops',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name) from public.stops where active),'[]'));
end $$;
-- To pick a driver without copying an id out of the database. Searched, never listed whole.
create function public.admin_find_people(p_name text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 if char_length(btrim(coalesce(p_name,'')))<2 then raise exception 'two letters required'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x)) from (select id,display_name as name,role from public.profiles where position(lower(btrim(p_name)) in lower(display_name))>0 order by display_name limit 10) x),'[]');
end $$;
create function public.admin_end_shifts(p_vehicle uuid,p_driver uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.shifts set ended_at=now() where vehicle_id=p_vehicle and ended_at is null and (p_driver is null or driver_id=p_driver);
 if found then delete from public.vehicle_positions where vehicle_id=p_vehicle; end if;
end $$;
create function public.admin_set_bus_active(p_vehicle uuid,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 if p_active is null then raise exception 'on or off required'; end if;
 perform 1 from public.vehicles where id=p_vehicle for update;
 if not found then raise exception 'bus not found'; end if;
 if p_active and exists(select 1 from public.vehicles v join public.vehicles o on o.route_id=v.route_id and lower(o.label)=lower(v.label) and o.id<>v.id and o.active where v.id=p_vehicle) then raise exception 'bus label already registered on route'; end if;
 update public.vehicles set active=p_active where id=p_vehicle;
 if not p_active then perform public.admin_end_shifts(p_vehicle,null); end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),case when p_active then 'admin_bus_on' else 'admin_bus_off' end,p_vehicle);
end $$;
create function public.admin_unassign_driver(p_driver uuid,p_vehicle uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 perform 1 from public.vehicles where id=p_vehicle for update;
 update public.driver_assignments set active=false where driver_id=p_driver and vehicle_id=p_vehicle and active;
 if not found then raise exception 'assignment not found'; end if;
 perform public.admin_end_shifts(p_vehicle,p_driver);
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_unassign_driver',p_vehicle);
end $$;
create function public.admin_unpublish_route(p_route uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 perform 1 from public.routes where id=p_route and active for update;
 if not found then raise exception 'published route required'; end if;
 if exists(select 1 from public.trips t join public.trip_legs l on l.trip_id=t.id where l.route_id=p_route and t.status in ('planned','active')) then raise exception 'a trip is using this route'; end if;
 if exists(select 1 from public.shifts h join public.vehicles v on v.id=h.vehicle_id where v.route_id=p_route and h.ended_at is null and h.expires_at>now()) then raise exception 'a bus is on shift on this route'; end if;
 update public.routes set active=false where id=p_route;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_unpublish_route',p_route);
end $$;
create function public.admin_rename_route(p_route uuid,p_name text,p_direction text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 100 or char_length(btrim(coalesce(p_direction,''))) not between 1 and 100 then raise exception 'valid route details required'; end if;
 update public.routes set name=btrim(p_name),direction=btrim(p_direction) where id=p_route and not active;
 if not found then raise exception 'draft route required'; end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_rename_route',p_route);
end $$;
create function public.admin_remove_last_stop(p_route uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 perform 1 from public.routes where id=p_route and not active for update;
 if not found then raise exception 'draft route required'; end if;
 delete from public.route_stops where route_id=p_route and sequence=(select max(sequence) from public.route_stops where route_id=p_route);
 if not found then raise exception 'no stop to remove'; end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_remove_last_stop',p_route);
end $$;
revoke all on function public.admin_fleet(),public.admin_find_people(text),public.admin_end_shifts(uuid,uuid),public.admin_set_bus_active(uuid,boolean),public.admin_unassign_driver(uuid,uuid),public.admin_unpublish_route(uuid),public.admin_rename_route(uuid,text,text),public.admin_remove_last_stop(uuid) from public,anon,authenticated;
grant execute on function public.admin_fleet(),public.admin_find_people(text),public.admin_set_bus_active(uuid,boolean),public.admin_unassign_driver(uuid,uuid),public.admin_unpublish_route(uuid),public.admin_rename_route(uuid,text,text),public.admin_remove_last_stop(uuid) to authenticated;
commit;

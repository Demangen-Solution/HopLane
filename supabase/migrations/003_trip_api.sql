begin;
create function public.start_transit_trip(p_origin jsonb,p_destination jsonb,p_budget int,p_arrival_by timestamptz,p_comfort text,p_legs jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v_trip uuid; v_leg jsonb; v_index smallint:=0; v_route uuid; v_board uuid; v_alight uuid; v_a int; v_b int;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid()) then raise exception 'authenticated profile required'; end if;
 if jsonb_typeof(p_origin) is distinct from 'object' or jsonb_typeof(p_destination) is distinct from 'object' or jsonb_typeof(p_legs) is distinct from 'array' or jsonb_array_length(p_legs) not between 1 and 9 or p_budget is null or p_budget<0 or p_comfort is null or p_comfort not in ('cheapest','fastest','balanced') then raise exception 'invalid trip'; end if;
 if not (p_origin ? 'lat' and p_origin ? 'lon' and p_destination ? 'lat' and p_destination ? 'lon') then raise exception 'coordinates required';end if;
 if jsonb_typeof(p_origin->'lat') is distinct from 'number' or jsonb_typeof(p_origin->'lon') is distinct from 'number' or jsonb_typeof(p_destination->'lat') is distinct from 'number' or jsonb_typeof(p_destination->'lon') is distinct from 'number' then raise exception 'invalid coordinates';end if;
 if (p_origin->>'lat')::numeric not between -90 and 90 or (p_destination->>'lat')::numeric not between -90 and 90 or (p_origin->>'lon')::numeric not between -180 and 180 or (p_destination->>'lon')::numeric not between -180 and 180 then raise exception 'invalid coordinates';end if;
 insert into public.trips(passenger_id,origin,destination,budget_pkr,arrival_by,comfort,status) values(auth.uid(),p_origin,p_destination,p_budget,p_arrival_by,p_comfort,'active') returning id into v_trip;
 for v_leg in select value from jsonb_array_elements(p_legs) loop
  if v_leg->>'kind'='walk' then insert into public.trip_legs(trip_id,sequence,kind) values(v_trip,v_index,'walk');
  elsif v_leg->>'kind'='bus' then
   v_route=(v_leg->>'route_id')::uuid;v_board=(v_leg->>'boarding_stop')::uuid;v_alight=(v_leg->>'alighting_stop')::uuid;
   select sequence into v_a from public.route_stops where route_id=v_route and stop_id=v_board;select sequence into v_b from public.route_stops where route_id=v_route and stop_id=v_alight;
   if v_a is null or v_b is null or v_a>=v_b or not exists(select 1 from public.routes where id=v_route and active) then raise exception 'invalid route direction or stops';end if;
   insert into public.trip_legs(trip_id,sequence,kind,route_id,boarding_stop,alighting_stop) values(v_trip,v_index,'bus',v_route,v_board,v_alight);
  else raise exception 'invalid leg';end if;
  v_index=v_index+1;
 end loop;
 if not exists(select 1 from public.trip_legs where trip_id=v_trip and kind='bus') then raise exception 'bus leg required';end if;
 return v_trip;
end $$;
create function public.cancel_transit_trip(p_trip uuid) returns void language plpgsql security definer set search_path='' as $$ begin
 update public.trips set status='cancelled' where id=p_trip and passenger_id=auth.uid() and status in ('active','planned');if not found then raise exception 'invalid or already finished trip';end if;
 update public.waiting_intents set state='cancelled' where trip_id=p_trip and passenger_id=auth.uid() and state='waiting';
end $$;
revoke all on function public.start_transit_trip(jsonb,jsonb,int,timestamptz,text,jsonb),public.cancel_transit_trip(uuid) from public;
grant execute on function public.start_transit_trip(jsonb,jsonb,int,timestamptz,text,jsonb),public.cancel_transit_trip(uuid) to authenticated;
commit;

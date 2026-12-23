begin;
-- Two fresh near-target fixes are required. Store timestamps, not passenger GPS history.
create table public.trip_progress_checks(leg_id uuid primary key references public.trip_legs on delete cascade,near_at timestamptz not null);
alter table public.trip_progress_checks enable row level security;revoke all on public.trip_progress_checks from anon,authenticated;
create function public.confirm_leg_arrival(p_leg uuid,p_lat double precision,p_lon double precision,p_accuracy real,p_observed timestamptz) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_leg public.trip_legs%rowtype;v_trip public.trips%rowtype;v_target extensions.geography;v_near timestamptz;v_next uuid;v_complete boolean;
begin
 if auth.uid() is null or p_lat is null or p_lat not between -90 and 90 or p_lon is null or p_lon not between -180 and 180 or p_accuracy is null or p_accuracy not between 0 and 35 or p_observed is null or p_observed>now()+interval '2 seconds' or p_observed<now()-interval '15 seconds' then raise exception 'fresh accurate location required';end if;
 select l.* into v_leg from public.trip_legs l join public.trips t on t.id=l.trip_id where l.id=p_leg and t.passenger_id=auth.uid();if not found then raise exception 'owned trip leg required';end if;
 select * into v_trip from public.trips where id=v_leg.trip_id and passenger_id=auth.uid() for update;
 select * into v_leg from public.trip_legs where id=p_leg;
 if v_leg.status='complete' then return jsonb_build_object('leg_complete',true,'trip_complete',v_trip.status='completed');end if;
 if v_trip.status<>'active' then raise exception 'trip is not active';end if;
 select id into v_next from public.trip_legs where trip_id=v_trip.id and status<>'complete' order by sequence limit 1;if v_next is distinct from p_leg then raise exception 'complete preceding leg first';end if;
 if v_leg.kind='bus' then
  if v_leg.status<>'active' or not exists(select 1 from public.waiting_intents where leg_id=p_leg and passenger_id=auth.uid() and state='boarded') then raise exception 'boarding confirmation required';end if;
  select location into v_target from public.stops where id=v_leg.alighting_stop;
 else
  select s.location into v_target from public.trip_legs l join public.stops s on s.id=l.boarding_stop where l.trip_id=v_trip.id and l.sequence>v_leg.sequence and l.kind='bus' order by l.sequence limit 1;
  if v_target is null then v_target=extensions.st_setsrid(extensions.st_makepoint((v_trip.destination->>'lon')::double precision,(v_trip.destination->>'lat')::double precision),4326)::extensions.geography;end if;
 end if;
 if v_target is null or not extensions.st_dwithin(v_target,extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography,greatest(35,p_accuracy+15)) then delete from public.trip_progress_checks where leg_id=p_leg;return jsonb_build_object('leg_complete',false,'trip_complete',false,'reason','not_near_target');end if;
 select near_at into v_near from public.trip_progress_checks where leg_id=p_leg;
 if v_near is null or p_observed-v_near>interval '20 seconds' then insert into public.trip_progress_checks(leg_id,near_at) values(p_leg,p_observed) on conflict(leg_id) do update set near_at=excluded.near_at;return jsonb_build_object('leg_complete',false,'trip_complete',false,'reason','await_second_fix');end if;
 if p_observed-v_near<interval '2 seconds' then return jsonb_build_object('leg_complete',false,'trip_complete',false,'reason','await_distinct_fix');end if;
 update public.trip_legs set status='complete' where id=p_leg;delete from public.trip_progress_checks where leg_id=p_leg;
 v_complete=not exists(select 1 from public.trip_legs where trip_id=v_trip.id and status<>'complete');
 if v_complete then update public.trips set status='completed',completed_at=now() where id=v_trip.id;update public.waiting_intents set state='cancelled' where trip_id=v_trip.id and state='waiting';end if;
 return jsonb_build_object('leg_complete',true,'trip_complete',v_complete);
end $$;
revoke all on function public.confirm_leg_arrival(uuid,double precision,double precision,real,timestamptz) from public;grant execute on function public.confirm_leg_arrival(uuid,double precision,double precision,real,timestamptz) to authenticated;
commit;

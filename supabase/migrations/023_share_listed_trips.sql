-- A private family link for trips on the listed routes. It shows steps the rider
-- marked, never a place or a name. One link per trip: a new one replaces the last.
begin;
alter table public.listed_trips
 add column done_steps int not null default 0 check(done_steps>=0),
 add column total_steps int check(total_steps between 1 and 9),
 add column share_hash text unique,
 add column share_expires_at timestamptz,
 add check(total_steps is null or done_steps<=total_steps);
create function public.share_listed_trip(p_id uuid,p_done int,p_total int,p_minutes int) returns text language plpgsql security definer set search_path='' as $$
declare v_token text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 if auth.uid() is null then raise exception 'sign in required' using errcode='42501'; end if;
 if p_minutes is null or p_minutes not between 5 and 120 or p_total is null or p_total not between 1 and 9 or p_done is null or p_done not between 0 and p_total then raise exception 'invalid share'; end if;
 update public.listed_trips set share_hash=encode(sha256(convert_to(v_token,'UTF8')),'hex'),share_expires_at=now()+make_interval(mins=>p_minutes),done_steps=p_done,total_steps=p_total
 where id=p_id and passenger_id=auth.uid() and completed_at is null;
 if not found then raise exception 'active owned trip required'; end if;
 return v_token;
end $$;
-- Late or repeated updates never move the trip backwards.
create function public.move_listed_trip(p_id uuid,p_done int) returns void language sql security definer set search_path='' as $$
 update public.listed_trips set done_steps=greatest(done_steps,least(p_done,total_steps))
 where id=p_id and passenger_id=auth.uid() and completed_at is null and total_steps is not null and p_done is not null
$$;
create function public.stop_listed_share(p_id uuid) returns void language sql security definer set search_path='' as $$
 update public.listed_trips set share_hash=null,share_expires_at=null where id=p_id and passenger_id=auth.uid()
$$;
create or replace function public.family_share_snapshot(p_token text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_hash text;v_trip uuid;v_location boolean;v_progress int;v_total int;v_pos jsonb;
begin
 if p_token is null or length(p_token)<>64 or p_token !~ '^[0-9a-f]{64}$' then return null;end if;
 v_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex');
 select done_steps,total_steps into v_progress,v_total from public.listed_trips where share_hash=v_hash and share_expires_at>now() and completed_at is null;
 if found then return jsonb_build_object('status','active','completed_legs',v_progress,'total_legs',v_total,'location',null);end if;
 select t.id,s.share_location into v_trip,v_location from public.share_tokens s join public.trips t on t.id=s.trip_id where s.token_hash=v_hash and s.revoked_at is null and s.expires_at>now() and t.status='active';if not found then return null;end if;
 select count(*) filter(where status='complete')::int,count(*)::int into v_progress,v_total from public.trip_legs where trip_id=v_trip;
 if v_location then select jsonb_build_object('lat',lat,'lon',lon,'observed_at',observed_at,'fresh',observed_at>=now()-interval '60 seconds') into v_pos from public.trip_shared_positions where trip_id=v_trip and observed_at>=now()-interval '10 minutes';end if;
 return jsonb_build_object('status','active','completed_legs',v_progress,'total_legs',v_total,'location',v_pos);
end $$;
revoke all on function public.share_listed_trip(uuid,int,int,int),public.move_listed_trip(uuid,int),public.stop_listed_share(uuid) from public,anon,authenticated;
grant execute on function public.share_listed_trip(uuid,int,int,int),public.move_listed_trip(uuid,int),public.stop_listed_share(uuid) to authenticated;
commit;

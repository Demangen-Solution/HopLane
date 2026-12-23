begin;
-- A private one-trip sharing link, never created or sent automatically.
alter table public.share_tokens add column share_location boolean not null default false;
create table public.trip_shared_positions(trip_id uuid primary key references public.trips on delete cascade,lat double precision not null check(lat between -90 and 90),lon double precision not null check(lon between -180 and 180),accuracy real not null check(accuracy between 0 and 60),observed_at timestamptz not null);
alter table public.trip_shared_positions enable row level security;revoke all on public.trip_shared_positions from anon,authenticated;
create function public.create_family_share(p_trip uuid,p_share_location boolean,p_minutes int default 60) returns text language plpgsql security definer set search_path='' as $$
declare v_token text;
begin
 if auth.uid() is null or p_share_location is null or p_minutes is null or p_minutes not between 5 and 120 or not exists(select 1 from public.trips where id=p_trip and passenger_id=auth.uid() and status='active') then raise exception 'active owned trip required';end if;
 v_token=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 insert into public.share_tokens(trip_id,token_hash,expires_at,share_location) values(p_trip,encode(sha256(convert_to(v_token,'UTF8')),'hex'),now()+make_interval(mins=>p_minutes),p_share_location);return v_token;
end $$;
create function public.revoke_family_shares(p_trip uuid) returns void language plpgsql security definer set search_path='' as $$ begin
 if not exists(select 1 from public.trips where id=p_trip and passenger_id=auth.uid()) then raise exception 'forbidden';end if;
 update public.share_tokens set revoked_at=now() where trip_id=p_trip and revoked_at is null;delete from public.trip_shared_positions where trip_id=p_trip;
end $$;
create function public.publish_family_position(p_trip uuid,p_lat double precision,p_lon double precision,p_accuracy real,p_at timestamptz) returns void language plpgsql security definer set search_path='' as $$ begin
 if p_lat is null or p_lat not between -90 and 90 or p_lon is null or p_lon not between -180 and 180 or p_accuracy is null or p_accuracy not between 0 and 60 or p_at is null or p_at<now()-interval '60 seconds' or p_at>now()+interval '5 seconds' then raise exception 'invalid position';end if;
 if not exists(select 1 from public.trips t join public.share_tokens s on s.trip_id=t.id where t.id=p_trip and t.passenger_id=auth.uid() and t.status='active' and s.share_location and s.revoked_at is null and s.expires_at>now()) then raise exception 'explicit active location share required';end if;
 insert into public.trip_shared_positions(trip_id,lat,lon,accuracy,observed_at) values(p_trip,p_lat,p_lon,p_accuracy,p_at) on conflict(trip_id) do update set lat=excluded.lat,lon=excluded.lon,accuracy=excluded.accuracy,observed_at=excluded.observed_at where public.trip_shared_positions.observed_at<excluded.observed_at;
end $$;
create function public.family_share_snapshot(p_token text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_trip uuid;v_location boolean;v_progress int;v_total int;v_pos jsonb;
begin
 if p_token is null or length(p_token)<>64 or p_token !~ '^[0-9a-f]{64}$' then return null;end if;
 select t.id,s.share_location into v_trip,v_location from public.share_tokens s join public.trips t on t.id=s.trip_id where s.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and s.revoked_at is null and s.expires_at>now() and t.status='active';if not found then return null;end if;
 select count(*) filter(where status='complete')::int,count(*)::int into v_progress,v_total from public.trip_legs where trip_id=v_trip;
 if v_location then select jsonb_build_object('lat',lat,'lon',lon,'observed_at',observed_at,'fresh',observed_at>=now()-interval '60 seconds') into v_pos from public.trip_shared_positions where trip_id=v_trip and observed_at>=now()-interval '10 minutes';end if;
 return jsonb_build_object('status','active','completed_legs',v_progress,'total_legs',v_total,'location',v_pos);
end $$;
revoke all on function public.create_family_share(uuid,boolean,int),public.revoke_family_shares(uuid),public.publish_family_position(uuid,double precision,double precision,real,timestamptz),public.family_share_snapshot(text) from public;
grant execute on function public.create_family_share(uuid,boolean,int),public.revoke_family_shares(uuid),public.publish_family_position(uuid,double precision,double precision,real,timestamptz) to authenticated;
grant execute on function public.family_share_snapshot(text) to anon,authenticated;
create function public.clear_finished_trip_share() returns trigger language plpgsql security definer set search_path='' as $$ begin if new.status in ('completed','cancelled') and old.status is distinct from new.status then update public.share_tokens set revoked_at=now() where trip_id=new.id and revoked_at is null;delete from public.trip_shared_positions where trip_id=new.id;end if;return new;end $$;
revoke all on function public.clear_finished_trip_share() from public;
create trigger trip_share_finished after update of status on public.trips for each row execute function public.clear_finished_trip_share();
commit;

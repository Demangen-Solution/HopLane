-- Points for trips on the listed routes. The rider reports these trips; no GPS proves them.
-- So the server keeps the clock and a daily limit, and the points stand apart from the
-- verified trips in reward_ledger. Points have no cash value.
begin;
create table public.listed_trips(id uuid primary key default gen_random_uuid(),passenger_id uuid not null references public.profiles on delete cascade,origin text not null check(char_length(origin) between 1 and 120),destination text not null check(char_length(destination) between 1 and 120),started_at timestamptz not null default now(),completed_at timestamptz,points int not null default 0 check(points>=0));
create index listed_trips_recent on public.listed_trips(passenger_id,started_at);
alter table public.listed_trips enable row level security;
revoke all on public.listed_trips from public,anon,authenticated;
create function public.start_listed_trip(p_origin text,p_destination text) returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_id uuid;
begin
 if v_user is null or not exists(select 1 from public.profiles where id=v_user) then raise exception 'sign in required' using errcode='42501'; end if;
 if p_origin=p_destination then raise exception 'two different stops required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('listed:'||v_user::text,0));
 if (select count(*) from public.listed_trips where passenger_id=v_user and started_at>now()-interval '1 day')>=30 then raise exception 'daily trip limit'; end if;
 -- One trip at a time: starting another gives up the unfinished one.
 delete from public.listed_trips where passenger_id=v_user and completed_at is null;
 insert into public.listed_trips(passenger_id,origin,destination) values(v_user,p_origin,p_destination) returning id into v_id;
 return v_id;
end $$;
-- 10 points when 10 minutes to 6 hours passed since the start, for 4 trips a day in Karachi.
create function public.complete_listed_trip(p_id uuid) returns int language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_trip public.listed_trips; v_points int:=0;
begin
 if v_user is null then raise exception 'sign in required' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('listed:'||v_user::text,0));
 select * into v_trip from public.listed_trips where id=p_id and passenger_id=v_user;
 if not found then raise exception 'trip not found'; end if;
 if v_trip.completed_at is not null then return v_trip.points; end if;
 if now()-v_trip.started_at between interval '10 minutes' and interval '6 hours'
 and (select count(*) from public.listed_trips where passenger_id=v_user and points>0 and (completed_at at time zone 'Asia/Karachi')::date=(now() at time zone 'Asia/Karachi')::date)<4 then v_points:=10; end if;
 update public.listed_trips set completed_at=now(),points=v_points where id=p_id;
 return v_points;
end $$;
create function public.my_points() returns int language sql stable security definer set search_path='' as $$
 select (coalesce((select sum(points) from public.listed_trips where passenger_id=auth.uid()),0)+coalesce((select sum(points) from public.reward_ledger where passenger_id=auth.uid() and not is_demo),0))::int
$$;
revoke all on function public.start_listed_trip(text,text),public.complete_listed_trip(uuid),public.my_points() from public,anon,authenticated;
grant execute on function public.start_listed_trip(text,text),public.complete_listed_trip(uuid),public.my_points() to authenticated;
commit;

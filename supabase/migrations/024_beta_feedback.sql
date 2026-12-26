-- What a public beta needs to learn from its riders: which listed routes are wrong,
-- where the app fails, and how many people use it. Riders write only through these
-- functions; only an admin reads the result.
begin;
create table public.route_reports(id uuid primary key default gen_random_uuid(),reporter_id uuid not null references public.profiles on delete cascade,route text not null check(char_length(route) between 1 and 80),from_stop text not null check(char_length(from_stop) between 1 and 120),to_stop text not null check(char_length(to_stop) between 1 and 120),reason text not null check(reason in ('not_running','wrong_stops','wrong_fare','other')),note text check(char_length(note) between 1 and 500),created_at timestamptz not null default now(),closed_at timestamptz);
create index route_reports_open on public.route_reports(created_at desc) where closed_at is null;
create index route_reports_reporter on public.route_reports(reporter_id,created_at);
-- No account, address or IP is kept with an error.
create table public.app_errors(id bigint generated always as identity primary key,message text not null,stack text,screen text,platform text not null,version text,created_at timestamptz not null default now());
create index app_errors_recent on public.app_errors(created_at);
-- One row per person per day in Karachi. It says that they came, not what they did.
create table public.active_days(day date not null,user_id uuid not null references public.profiles on delete cascade,primary key(day,user_id));
create index active_days_user on public.active_days(user_id);
create index listed_trips_started on public.listed_trips(started_at);
alter table public.route_reports enable row level security;
alter table public.app_errors enable row level security;
alter table public.active_days enable row level security;
revoke all on public.route_reports,public.app_errors,public.active_days from public,anon,authenticated;
create function public.report_route(p_route text,p_from text,p_to text,p_reason text,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_note text:=nullif(btrim(p_note),'');
begin
 if v_user is null or not exists(select 1 from public.profiles where id=v_user) then raise exception 'sign in required' using errcode='42501'; end if;
 if p_reason='other' and v_note is null then raise exception 'note required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('report:'||v_user::text,0));
 if (select count(*) from public.route_reports where reporter_id=v_user and created_at>now()-interval '1 day')>=20 then raise exception 'daily report limit'; end if;
 insert into public.route_reports(reporter_id,route,from_stop,to_stop,reason,note) values(v_user,p_route,p_from,p_to,p_reason,v_note);
end $$;
-- Open to signed-out visitors, because sign-in itself can fail. The hourly cap bounds
-- what a script can write, and rows go after 30 days.
create function public.log_app_error(p_message text,p_stack text,p_screen text,p_platform text,p_version text) returns void language plpgsql security definer set search_path='' as $$
begin
 if nullif(btrim(p_message),'') is null then return; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('app_errors',0));
 delete from public.app_errors where created_at<now()-interval '30 days';
 if (select count(*) from public.app_errors where created_at>now()-interval '1 hour')>=100 then return; end if;
 insert into public.app_errors(message,stack,screen,platform,version) values(left(p_message,300),left(p_stack,1500),left(p_screen,80),left(coalesce(p_platform,'unknown'),20),left(p_version,20));
end $$;
create function public.mark_active() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid()) then raise exception 'sign in required' using errcode='42501'; end if;
 delete from public.active_days where day<(now() at time zone 'Asia/Karachi')::date-90;
 insert into public.active_days(day,user_id) values((now() at time zone 'Asia/Karachi')::date,auth.uid()) on conflict do nothing;
end $$;
create function public.admin_beta_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_today date:=(now() at time zone 'Asia/Karachi')::date;
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 return jsonb_build_object(
  'days',(select jsonb_agg(jsonb_build_object('day',d.day,
    'people',(select count(*) from public.active_days a where a.day=d.day),
    'trips',(select count(*) from public.listed_trips t where t.started_at>=d.day::timestamp at time zone 'Asia/Karachi' and t.started_at<(d.day+1)::timestamp at time zone 'Asia/Karachi'),
    'errors',(select count(*) from public.app_errors e where e.created_at>=d.day::timestamp at time zone 'Asia/Karachi' and e.created_at<(d.day+1)::timestamp at time zone 'Asia/Karachi')) order by d.day desc)
   from (select v_today-n as day from generate_series(0,6) n) d),
  'week_people',(select count(distinct user_id) from public.active_days where day>v_today-7),
  'returning_people',(select count(*) from (select user_id from public.active_days where day>v_today-7 group by user_id having count(*)>1) r),
  'top_trips',coalesce((select jsonb_agg(to_jsonb(x)) from (select origin,destination,count(*)::int as trips from public.listed_trips where started_at>now()-interval '30 days' group by origin,destination order by count(*) desc,origin,destination limit 10) x),'[]'),
  'open_reports',(select count(*) from public.route_reports where closed_at is null),
  'reports',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,route,from_stop,to_stop,reason,note,created_at from public.route_reports where closed_at is null order by created_at desc limit 50) x),'[]'),
  'errors',coalesce((select jsonb_agg(to_jsonb(x)) from (select message,screen,platform,version,count(*)::int as times,max(created_at) as last_at from public.app_errors where created_at>now()-interval '7 days' group by message,screen,platform,version order by max(created_at) desc limit 20) x),'[]'));
end $$;
create function public.admin_close_report(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 update public.route_reports set closed_at=now() where id=p_id and closed_at is null;
 if not found then raise exception 'open report not found'; end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'admin_close_report',p_id);
end $$;
revoke all on function public.report_route(text,text,text,text,text),public.log_app_error(text,text,text,text,text),public.mark_active(),public.admin_beta_overview(),public.admin_close_report(uuid) from public,anon,authenticated;
grant execute on function public.report_route(text,text,text,text,text),public.mark_active(),public.admin_beta_overview(),public.admin_close_report(uuid) to authenticated;
grant execute on function public.log_app_error(text,text,text,text,text) to anon,authenticated;
commit;

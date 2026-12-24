-- One shared allowance for paid voice calls. Edge functions run as many
-- isolates, so an in-memory counter alone cannot cap the provider bill.
begin;
create table public.voice_usage(id bigint generated always as identity primary key,user_id uuid not null references public.profiles on delete cascade,kind text not null check(kind in ('intent','audio')),used_at timestamptz not null default now());
create index voice_usage_recent on public.voice_usage(kind,used_at);
create index voice_usage_user on public.voice_usage(user_id,kind,used_at);
alter table public.voice_usage enable row level security;
revoke all on public.voice_usage from public,anon,authenticated;
-- True when this call may proceed. The function runs as the signed-in person, so
-- calling it directly can only use up that person's own allowance.
create function public.consume_voice_quota(p_kind text) returns boolean
language plpgsql security definer set search_path='' as $$
declare per_minute int; per_day int; everyone_per_day constant int:=1000;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid()) then raise exception 'authenticated profile required' using errcode='42501'; end if;
 if p_kind='intent' then per_minute:=5; per_day:=60;
 elsif p_kind='audio' then per_minute:=3; per_day:=40;
 else raise exception 'unknown voice kind'; end if;
 -- One lock per kind keeps parallel requests from passing the shared cap.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('voice:'||p_kind,0));
 delete from public.voice_usage where kind=p_kind and used_at<now()-interval '1 day';
 if (select count(*) from public.voice_usage where user_id=auth.uid() and kind=p_kind and used_at>now()-interval '1 minute')>=per_minute
 or (select count(*) from public.voice_usage where user_id=auth.uid() and kind=p_kind)>=per_day
 or (select count(*) from public.voice_usage where kind=p_kind)>=everyone_per_day then return false; end if;
 insert into public.voice_usage(user_id,kind) values(auth.uid(),p_kind);
 return true;
end $$;
revoke all on function public.consume_voice_quota(text) from public,anon,authenticated;
grant execute on function public.consume_voice_quota(text) to authenticated;
commit;

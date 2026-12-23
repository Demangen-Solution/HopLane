begin;
-- Route-stop invalidation only; no passenger identifier, exact location, or raw wait rows exposed.
create table public.stop_wait_events(route_id uuid not null references public.routes,stop_id uuid not null references public.stops,revision bigint not null default 1,updated_at timestamptz not null default now(),primary key(route_id,stop_id));
alter table public.stop_wait_events enable row level security;
revoke all on public.stop_wait_events from anon,authenticated;
grant select on public.stop_wait_events to authenticated;
create function public.driver_serves_route(p_route uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.shifts s join public.vehicles v on v.id=s.vehicle_id join public.driver_assignments a on a.driver_id=s.driver_id and a.vehicle_id=s.vehicle_id where s.driver_id=auth.uid() and s.ended_at is null and s.expires_at>now() and a.active and v.verified and v.active and v.route_id=p_route) $$;
revoke all on function public.driver_serves_route(uuid) from public;
grant execute on function public.driver_serves_route(uuid) to authenticated;
create policy driver_stop_events on public.stop_wait_events for select to authenticated using(public.driver_serves_route(route_id));
create function public.signal_wait_revision() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='UPDATE' and new.state=old.state and new.vehicle_id is not distinct from old.vehicle_id and new.expires_at=old.expires_at then return new;end if;
 insert into public.stop_wait_events(route_id,stop_id) values(new.route_id,new.stop_id) on conflict(route_id,stop_id) do update set revision=public.stop_wait_events.revision+1,updated_at=now();
 return new;
end $$;
revoke all on function public.signal_wait_revision() from public;
create trigger waiting_signal after insert or update of state,vehicle_id,expires_at on public.waiting_intents for each row execute function public.signal_wait_revision();
-- On Supabase these scoped events and bus-only positions are streamed to authenticated clients.
-- Local PostgreSQL test fixtures may not have a publication; skip only when absent.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='vehicle_positions') then alter publication supabase_realtime add table public.vehicle_positions;end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='stop_wait_events') then alter publication supabase_realtime add table public.stop_wait_events;end if;
 end if;
end $$;
commit;

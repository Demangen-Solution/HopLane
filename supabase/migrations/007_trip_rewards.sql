begin;
alter table public.reward_ledger add column is_demo boolean not null default true;
create function public.credit_completed_trip() returns trigger language plpgsql security definer set search_path='' as $$
declare v_demo boolean;
begin
 if new.status='completed' and old.status is distinct from new.status and new.completed_at is not null and exists(select 1 from public.trip_legs where trip_id=new.id and kind='bus') and not exists(select 1 from public.trip_legs where trip_id=new.id and status<>'complete') then
  select coalesce(bool_or(r.is_demo),true) into v_demo from public.trip_legs l join public.routes r on r.id=l.route_id where l.trip_id=new.id and l.kind='bus';
  insert into public.reward_ledger(trip_id,passenger_id,points,is_demo) values(new.id,new.passenger_id,10,v_demo) on conflict(trip_id) do nothing;
 end if;
 return new;
end $$;
revoke all on function public.credit_completed_trip() from public;
create trigger reward_completed_trip after update of status on public.trips for each row execute function public.credit_completed_trip();
commit;

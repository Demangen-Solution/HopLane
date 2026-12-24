-- A person can permanently delete their own account and personal records.
-- Audit entries stay, without the link to the person who made them.
begin;
create function public.delete_my_account() returns void language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'sign in required' using errcode='42501'; end if;
 -- Two admins leaving together must not both see the other one as remaining.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('delete_my_account:admin',0));
 if exists(select 1 from public.profiles where id=v_user and role='admin')
 and not exists(select 1 from public.profiles where id<>v_user and role='admin') then raise exception 'last admin'; end if;
 perform 1 from public.trips where passenger_id=v_user order by id for update;
 -- Cancelling first tells the driver's screen that this person is no longer waiting.
 update public.waiting_intents set state='cancelled' where passenger_id=v_user and state='waiting';
 delete from public.reward_ledger where passenger_id=v_user;
 delete from public.waiting_intents where passenger_id=v_user;
 -- Legs, family links, shared positions and arrival checks go with the trip.
 delete from public.trips where passenger_id=v_user;
 delete from public.vehicle_positions where vehicle_id in (select vehicle_id from public.shifts where driver_id=v_user and ended_at is null);
 delete from public.shifts where driver_id=v_user;
 delete from public.driver_assignments where driver_id=v_user;
 update public.audit_events set actor_id=null where actor_id=v_user;
 -- The profile and voice counts go with the sign-in record.
 delete from auth.users where id=v_user;
end $$;
revoke all on function public.delete_my_account() from public,anon,authenticated;
grant execute on function public.delete_my_account() to authenticated;
commit;

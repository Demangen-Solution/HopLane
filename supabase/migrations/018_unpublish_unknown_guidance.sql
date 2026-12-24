-- Withdrawing guidance is a safety action. An unknown ID must not look successful,
-- or an administrator could leave outdated directions public without noticing.
begin;
create or replace function public.unpublish_shared_guidance(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 update public.shared_transport_journeys set active=false where id=p_id;
 if not found then raise exception 'unknown guidance'; end if;
end $$;
revoke all on function public.unpublish_shared_guidance(uuid) from public,anon,authenticated;
grant execute on function public.unpublish_shared_guidance(uuid) to authenticated;
commit;

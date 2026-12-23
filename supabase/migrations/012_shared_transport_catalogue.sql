-- Curated static guidance only. No tracking, booking, passenger or vehicle tables.
begin;
create table public.shared_transport_journeys(
  id uuid primary key default gen_random_uuid(),
  origin text not null check(char_length(trim(origin)) between 1 and 150),
  destination text not null check(char_length(trim(destination)) between 1 and 150),
  legs jsonb not null,
  source_url text not null check(char_length(source_url) <= 2000 and source_url ~ '^https://[^[:space:]]+$'),
  verified_at timestamptz,
  expires_at timestamptz,
  active boolean not null default false,
  check(verified_at is null or expires_at > verified_at)
);
alter table public.shared_transport_journeys enable row level security;
revoke all on public.shared_transport_journeys from public,anon,authenticated;
-- Check stop ordering, modes, and static fare/time/walking fields.
create function public.valid_shared_guidance(p_origin text,p_destination text,p_legs jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare l jsonb; previous text:=p_origin; rides int:=0; stop_name jsonb;
begin
 if jsonb_typeof(p_legs) is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_legs) not between 1 and 20 then return false; end if;
 for l in select value from jsonb_array_elements(p_legs) loop
  if jsonb_typeof(l) is distinct from 'object' or jsonb_typeof(l->'from') is distinct from 'string' or jsonb_typeof(l->'to') is distinct from 'string'
     or l->>'from' is distinct from previous or char_length(trim(l->>'to')) not between 1 and 150
     or jsonb_typeof(l->'minutes') is distinct from 'number' or (l->>'minutes')::numeric not between 1 and 720 then return false; end if;
  if l->>'kind'='walk' then
   if l - array['kind','from','to','metres','minutes'] <> '{}'::jsonb or jsonb_typeof(l->'metres') is distinct from 'number' or (l->>'metres')::numeric not between 1 and 20000 then return false; end if;
  elsif l->>'kind'='ride' then
   if l - array['kind','mode','from','to','stops','farePkr','minutes','sourceUrl'] <> '{}'::jsonb
      or coalesce(l->>'mode','') not in ('chingchi','shared-rickshaw')
      or jsonb_typeof(l->'farePkr') is distinct from 'number' or (l->>'farePkr')::numeric not between 0 and 100000
      or jsonb_typeof(l->'stops') is distinct from 'array'
      or jsonb_typeof(l->'sourceUrl') is distinct from 'string' or char_length(l->>'sourceUrl') > 2000 or l->>'sourceUrl' !~ '^https://[^[:space:]]+$' then return false; end if;
   if jsonb_array_length(l->'stops')>50 then return false; end if;
   for stop_name in select value from jsonb_array_elements(l->'stops') loop
    if jsonb_typeof(stop_name) is distinct from 'string' or char_length(trim(stop_name#>>'{}')) not between 1 and 150 then return false; end if;
   end loop;
   rides:=rides+1;
  else return false;
  end if;
  previous:=l->>'to';
 end loop;
 return rides>0 and previous=p_destination;
exception when others then return false;
end $$;
revoke all on function public.valid_shared_guidance(text,text,jsonb) from public,anon,authenticated;
alter table public.shared_transport_journeys add constraint shared_legs_valid check(public.valid_shared_guidance(origin,destination,legs));
-- Admin-only curate/publish. A source must support the whole route, and each ride
-- source must support that stop sequence plus observed fare/time estimates.
create function public.publish_shared_guidance(p_origin text,p_destination text,p_legs jsonb,p_source_url text,p_expires_at timestamptz,p_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 if p_origin is null or p_destination is null or p_origin=p_destination or p_source_url is null
 or p_expires_at is null or p_expires_at<=now() or p_expires_at>now()+interval '90 days'
 or not public.valid_shared_guidance(trim(p_origin),trim(p_destination),p_legs) then raise exception 'invalid guidance'; end if;
 if p_id is null then
  insert into public.shared_transport_journeys(origin,destination,legs,source_url,verified_at,expires_at,active)
  values(trim(p_origin),trim(p_destination),p_legs,p_source_url,now(),p_expires_at,true) returning id into result;
 else
  update public.shared_transport_journeys set origin=trim(p_origin), destination=trim(p_destination),legs=p_legs,source_url=p_source_url,verified_at=now(),expires_at=p_expires_at,active=true where id=p_id returning id into result;
  if result is null then raise exception 'unknown guidance'; end if;
 end if;
 return result;
end $$;
create function public.unpublish_shared_guidance(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin required' using errcode='42501'; end if;
 update public.shared_transport_journeys set active=false where id=p_id;
end $$;
revoke all on function public.publish_shared_guidance(text,text,jsonb,text,timestamptz,uuid) from public,anon,authenticated;
revoke all on function public.unpublish_shared_guidance(uuid) from public,anon,authenticated;
grant execute on function public.publish_shared_guidance(text,text,jsonb,text,timestamptz,uuid) to authenticated;
grant execute on function public.unpublish_shared_guidance(uuid) to authenticated;
-- Fail closed, never suggest an unverified or expired route, never synthesize routes.
create function public.find_shared_guidance(p_origin text,p_destination text,p_mode text default 'all')
returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(to_jsonb(q)), '[]'::jsonb)
from (
 select id,origin,destination,legs,source_url,verified_at,expires_at
 from public.shared_transport_journeys j
 where j.active and j.verified_at is not null and j.verified_at<=now() and j.expires_at>now()
 and length(p_origin)<=150 and length(p_destination)<=150
 and lower(trim(j.origin))=lower(trim(p_origin)) and lower(trim(j.destination))=lower(trim(p_destination))
 and p_mode in ('all','chingchi','shared-rickshaw')
 and (p_mode='all' or not exists(select 1 from jsonb_array_elements(j.legs) l where l->>'kind'='ride' and l->>'mode'<>p_mode))
 order by j.verified_at desc,j.id limit 20
) q
$$;
revoke all on function public.find_shared_guidance(text,text,text) from public,anon,authenticated;
grant execute on function public.find_shared_guidance(text,text,text) to anon,authenticated;
commit;

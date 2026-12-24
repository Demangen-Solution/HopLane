-- Supabase managed projects grant anon/authenticated function EXECUTE by default.
-- Earlier migrations revoke PUBLIC but managed defaults grant the named roles
-- directly. Enforce the original per-RPC policy without changing intended grants.
revoke execute on function
  public.is_admin(),
  public.assign_verified_driver(uuid,uuid),
  public.start_bus_shift(uuid),
  public.stop_bus_shift(uuid),
  public.publish_vehicle_position(uuid,double precision,double precision,real,real,real,timestamptz),
  public.cancel_transit_trip(uuid),
  public.mark_waiting(uuid,uuid,double precision,double precision,real),
  public.confirm_bus_boarding(uuid,uuid),
  public.cancel_waiting(uuid),
  public.driver_waiting_count(uuid,uuid),
  public.driver_serves_route(uuid),
  public.confirm_leg_arrival(uuid,double precision,double precision,real,timestamptz),
  public.create_family_share(uuid,boolean,int),
  public.revoke_family_shares(uuid),
  public.publish_family_position(uuid,double precision,double precision,real,timestamptz),
  public.admin_create_route(text,text,text,timestamptz,boolean),
  public.admin_create_stop(text,double precision,double precision,text,timestamptz),
  public.admin_append_route_stop(uuid,uuid,int),
  public.admin_set_fare(uuid,int,text,timestamptz,boolean),
  public.admin_publish_route(uuid),
  public.admin_register_bus(uuid,text,boolean),
  public.set_route_operating_rules(uuid,time,time,smallint[],int,text,timestamptz,timestamptz),
  public.get_route_catalogue()
from anon;

-- Trigger-only helpers are not RPCs. Trigger execution is unaffected.
revoke execute on function
  public.create_profile(),
  public.signal_wait_revision(),
  public.credit_completed_trip(),
  public.clear_finished_trip_share()
from anon, authenticated;

-- Intentional unauthenticated reads remain family_share_snapshot (token-gated)
-- and find_shared_guidance (published, verified, expiry-gated). No new grants.

import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { postgis } });
await db.waitReady;
const uid = "00000000-0000-0000-0000-000000000001",
  other = "00000000-0000-0000-0000-000000000002",
  driver = "00000000-0000-0000-0000-000000000003";
try {
  await db.exec(
    `create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;`,
  );
  for (const f of [
    "001_core.sql",
    "002_driver_sessions.sql",
    "003_trip_api.sql",
    "004_smart_stop.sql",
    "005_realtime_events.sql",
    "006_trip_progress.sql",
    "007_trip_rewards.sql",
    "008_family_share.sql",
    "009_admin_operations.sql",
    "010_route_catalogue.sql",
    "011_passenger_active_trip.sql",
  ])
    await db.exec(
      await readFile(new URL("../migrations/" + f, import.meta.url), "utf8"),
    );
  await db.query(
    "insert into auth.users(id,raw_user_meta_data) values($1,'{}'),($2,'{}'),($3,'{}')",
    [uid, other, driver],
  );
  const route = (
    await db.query(
      "insert into public.routes(name,direction,source_url,verified_at,is_demo) values('Verified Bus','East','https://example.com',now(),false) returning id",
    )
  ).rows[0].id;
  const stops = (
    await db.query(
      "insert into public.stops(name,location) values('A',extensions.st_setsrid(extensions.st_makepoint(67,24.8),4326)::extensions.geography),('B',extensions.st_setsrid(extensions.st_makepoint(67.1,24.8),4326)::extensions.geography) returning id",
    )
  ).rows;
  const vehicle = (
    await db.query(
      "insert into public.vehicles(route_id,label,verified) values($1,'Bus one',true),($1,'Unassigned bus',true) returning id",
      [route],
    )
  ).rows[0].id;
  await db.query("update public.profiles set role='driver' where id=$1", [
    driver,
  ]);
  await db.query(
    "insert into public.driver_assignments(driver_id,vehicle_id) values($1,$2)",
    [driver, vehicle],
  );
  await db.query(
    "insert into public.shifts(driver_id,vehicle_id,starts_at,expires_at) values($1,$2,now()-interval '5 minutes',now()+interval '1 hour')",
    [driver, vehicle],
  );
  await db.query(
    "insert into public.vehicle_positions(vehicle_id,route_id,lat,lon,accuracy_m,observed_at) values($1,$2,24.8,67,8,now())",
    [vehicle, route],
  );
  const trip = (
    await db.query(
      'insert into public.trips(passenger_id,origin,destination,status) values($1,\'{"lat":24.8,"lon":67}\',\'{"lat":24.8,"lon":67.1}\',\'active\') returning id',
      [uid],
    )
  ).rows[0].id;
  const leg = (
    await db.query(
      "insert into public.trip_legs(trip_id,sequence,kind,route_id,boarding_stop,alighting_stop) values($1,0,'bus',$2,$3,$4) returning id",
      [trip, route, stops[0].id, stops[1].id],
    )
  ).rows[0].id;
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]);
  await db.exec("set role authenticated");
  const get = async () =>
    (await db.query("select public.get_active_trip_context($1) r", [trip]))
      .rows[0].r;
  let c = await get();
  assert.equal(c.ownerId, uid);
  assert.equal(c.current.legId, leg);
  assert.equal(c.current.target.name, "A");
  assert.equal(c.current.vehicles.length, 1);
  assert.equal(c.current.vehicles[0].id, vehicle);
  assert.ok(c.current.vehicles[0].position);
  assert.ok(!JSON.stringify(c).includes(driver));
  await db.query("select public.mark_waiting($1,null,24.8,67,8)", [leg]);
  c = await get();
  assert.equal(c.current.waiting.state, "waiting");
  await db.query("select public.confirm_bus_boarding($1,$2)", [leg, vehicle]);
  c = await get();
  assert.equal(c.current.waiting.state, "boarded");
  assert.equal(c.current.target.name, "B");
  await db.query(
    "select public.confirm_leg_arrival($1,24.8,67.1,8,now()-interval '3 seconds')",
    [leg],
  );
  await db.query("select public.confirm_leg_arrival($1,24.8,67.1,8,now())", [
    leg,
  ]);
  c = await get();
  assert.equal(c.status, "completed");
  assert.equal(c.current, null);
  assert.deepEqual(c.reward, { points: 10, isDemo: false });
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    other,
  ]);
  await assert.rejects(get);
  await db.exec("reset role");
  // A disabled first boarding stop must not silently skip to the next bus.
  const transferTrip = (await db.query("insert into public.trips(passenger_id,origin,destination,status) values($1,'{}','{\"lat\":24.8,\"lon\":67.1}','active') returning id",[uid])).rows[0].id;
  await db.query("insert into public.trip_legs(trip_id,sequence,kind) values($1,0,'walk')",[transferTrip]);
  await db.query("insert into public.trip_legs(trip_id,sequence,kind,route_id,boarding_stop,alighting_stop) values($1,1,'bus',$2,$3,$4),($1,2,'bus',$2,$4,$3)",[transferTrip,route,stops[0].id,stops[1].id]);
  await db.query("update public.stops set active=false where id=$1",[stops[0].id]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);
  await db.exec("set role authenticated");
  await assert.rejects(()=>db.query("select public.get_active_trip_context($1)",[transferTrip]),/upcoming stop unavailable/);
  await db.exec("reset role");
  await db.exec("set role anon");
  await assert.rejects(get);
  console.log(
    "PASS owner isolation, active assigned bus privacy, waiting/boarded context, final reward",
  );
} finally {
  await db.close();
}

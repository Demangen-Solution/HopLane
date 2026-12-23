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
    "009_admin_operations.sql",
    "010_route_catalogue.sql",
    "013_verified_bus_eta.sql",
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
      "insert into public.routes(name,direction,source_url,verified_at,is_demo) values('Verified Bus','East','https://example.test/route',now(),false) returning id",
    )
  ).rows[0].id;
  const stops = (
    await db.query(
      "insert into public.stops(name,location,source_url,verified_at) values('A',extensions.st_setsrid(extensions.st_makepoint(67,24.8),4326)::extensions.geography,'https://example.test/a',now()),('B',extensions.st_setsrid(extensions.st_makepoint(67.02,24.8),4326)::extensions.geography,'https://example.test/b',now()) returning id",
    )
  ).rows;
  await db.query(
    "insert into public.route_stops(route_id,stop_id,sequence,minutes_from_previous) values($1,$2,0,0),($1,$3,1,10)",
    [route, stops[0].id, stops[1].id],
  );
  await db.query(
    "insert into public.route_operating_rules(route_id,from_local,to_local,days_of_week,estimated_wait_minutes,source_url,verified_at,valid_until) values($1,'00:00','24:00',array[0,1,2,3,4,5,6]::smallint[],10,'https://example.test/schedule',now(),now()+interval '1 day')",
    [route],
  );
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
    "insert into public.vehicle_positions(vehicle_id,route_id,lat,lon,accuracy_m,speed_mps,heading,observed_at) values($1,$2,24.8,67.01,8,10,90,now())",
    [vehicle, route],
  );
  const trip = (
    await db.query(
      'insert into public.trips(passenger_id,origin,destination,status) values($1,\'{"lat":24.8,"lon":67}\',\'{"lat":24.8,"lon":67.02}\',\'active\') returning id',
      [uid],
    )
  ).rows[0].id;
  await db.query(
    "insert into public.trip_legs(trip_id,sequence,kind,route_id,boarding_stop,alighting_stop) values($1,0,'bus',$2,$3,$4)",
    [trip, route, stops[0].id, stops[1].id],
  );
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]);
  await db.exec("set role authenticated");
  const get = async () =>
    (await db.query("select public.get_bus_eta_context($1) r", [trip])).rows[0]
      .r;
  let c = await get();
  assert.equal(c.ownerId, uid);
  assert.equal(c.targetStopId, stops[0].id);
  assert.equal(c.stops.length, 2);
  assert.equal(c.vehicles.length, 1);
  assert.equal(c.vehicles[0].vehicleId, vehicle);
  assert.equal(c.vehicles[0].speedMps, 10);
  assert.equal(c.vehicles[0].heading, 90);
  assert.ok(!JSON.stringify(c).includes(driver));
  await db.exec("reset role");
  await db.query(
    "update public.vehicle_positions set observed_at=now()-interval '35 seconds' where vehicle_id=$1",
    [vehicle],
  );
  await db.exec("set role authenticated");
  c = await get();
  assert.deepEqual(c.vehicles, []);
  await db.exec("reset role");
  // 101 fresh, assigned vehicles: the farthest is intentionally excluded.
  await db.exec(
    "insert into auth.users(id,raw_user_meta_data) select ('20000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,'{}'::jsonb from generate_series(100,200) i",
  );
  await db.exec(
    "update public.profiles set role='driver' where id::text like '20000000-%'",
  );
  await db.query(
    "insert into public.vehicles(id,route_id,label,verified) select ('30000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,$1,'Test '||i,true from generate_series(100,200) i",
    [route],
  );
  await db.exec(
    "insert into public.driver_assignments(driver_id,vehicle_id) select ('20000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,('30000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid from generate_series(100,200) i",
  );
  await db.exec(
    "insert into public.shifts(driver_id,vehicle_id,starts_at,expires_at) select driver_id,vehicle_id,now()-interval '1 minute',now()+interval '1 hour' from public.driver_assignments where vehicle_id::text like '30000000-%'",
  );
  await db.query(
    "insert into public.vehicle_positions(vehicle_id,route_id,lat,lon,accuracy_m,speed_mps,heading,observed_at) select ('30000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,$1,24.8,67+i/100000.0,8,8,90,now() from generate_series(100,200) i",
    [route],
  );
  await db.exec("set role authenticated");
  c = await get();
  assert.equal(c.vehicles.length, 100);
  assert.equal(c.vehicles[0].vehicleId, "30000000-0000-0000-0000-000000000100");
  assert.equal(
    c.vehicles.at(-1).vehicleId,
    "30000000-0000-0000-0000-000000000199",
  );

  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    other,
  ]);
  await assert.rejects(get);
  await db.exec("reset role; set role anon");
  await assert.rejects(get);
  console.log(
    "PASS ETA owner isolation, verified ordered stops, assigned fresh positions, stale exclusion, 100 vehicle cap and driver privacy",
  );
} finally {
  await db.close();
}

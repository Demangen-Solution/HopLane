import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { postgis } });
await db.waitReady;
const driver = "00000000-0000-0000-0000-000000000001",
  passenger = "00000000-0000-0000-0000-000000000002";
try {
  await db.exec(
    `create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;`,
  );
  for (const f of [
    "001_core.sql",
    "002_driver_sessions.sql",
    "003_trip_api.sql",
    "004_smart_stop.sql",
    "009_admin_operations.sql",
    "014_driver_upcoming_stop.sql",
  ])
    await db.exec(
      await readFile(new URL("../migrations/" + f, import.meta.url), "utf8"),
    );
  await db.query(
    "insert into auth.users(id,raw_user_meta_data) values($1,'{}'),($2,'{}')",
    [driver, passenger],
  );
  await db.query("update public.profiles set role='driver' where id=$1", [
    driver,
  ]);
  const route = (
    await db.query(
      "insert into public.routes(name,direction,source_url,verified_at,is_demo) values('Verified Bus','East','https://example.test/route',now(),false) returning id",
    )
  ).rows[0].id;
  const stops = (
    await db.query(
      "insert into public.stops(name,location,source_url,verified_at) values('A',extensions.st_setsrid(extensions.st_makepoint(67,24.8),4326)::extensions.geography,'https://example.test/a',now()),('B',extensions.st_setsrid(extensions.st_makepoint(67.01,24.8),4326)::extensions.geography,'https://example.test/b',now()),('C',extensions.st_setsrid(extensions.st_makepoint(67.02,24.8),4326)::extensions.geography,'https://example.test/c',now()),('Other',extensions.st_setsrid(extensions.st_makepoint(67.015,24.8),4326)::extensions.geography,'https://example.test/other',now()) returning id",
    )
  ).rows.map((x) => x.id);
  await db.query(
    "insert into public.route_stops(route_id,stop_id,sequence,minutes_from_previous) values($1,$2,0,0),($1,$3,1,5),($1,$4,2,5)",
    [route, ...stops.slice(0, 3)],
  );
  const vehicle = (
    await db.query(
      "insert into public.vehicles(route_id,label,verified) values($1,'Bus one',true) returning id",
      [route],
    )
  ).rows[0].id;
  await db.query(
    "insert into public.driver_assignments(driver_id,vehicle_id) values($1,$2)",
    [driver, vehicle],
  );
  const shift = (
    await db.query(
      "insert into public.shifts(driver_id,vehicle_id,starts_at,expires_at) values($1,$2,now()-interval '5 minutes',now()+interval '1 hour') returning id",
      [driver, vehicle],
    )
  ).rows[0].id;
  await db.query(
    "insert into public.vehicle_positions(vehicle_id,route_id,lat,lon,accuracy_m,speed_mps,heading,observed_at) values($1,$2,24.8,67.005,8,10,90,now())",
    [vehicle, route],
  );
  const trip = (
    await db.query(
      'insert into public.trips(passenger_id,origin,destination,status) values($1,\'{"lat":24.8,"lon":67.01}\',\'{"lat":24.8,"lon":67.02}\',\'active\') returning id',
      [passenger],
    )
  ).rows[0].id;
  const leg = (
    await db.query(
      "insert into public.trip_legs(trip_id,sequence,kind,route_id,boarding_stop,alighting_stop) values($1,0,'bus',$2,$3,$4) returning id",
      [trip, route, stops[1], stops[2]],
    )
  ).rows[0].id;
  await db.query(
    "insert into public.waiting_intents(trip_id,leg_id,passenger_id,route_id,stop_id,expires_at) values($1,$2,$3,$4,$5,now()+interval '10 minutes')",
    [trip, leg, passenger, route, stops[1]],
  );
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    driver,
  ]);
  await db.exec("set role authenticated");
  const get = async (manual = null) =>
    (
      await db.query("select public.get_driver_upcoming_stop($1,$2) r", [
        shift,
        manual,
      ])
    ).rows[0].r;
  const drive = async (lat, lon, speed, heading, stale = false) => {
    await db.exec("reset role");
    await db.query(
      "update public.vehicle_positions set lat=$2,lon=$3,speed_mps=$4,heading=$5,observed_at=now() - case when $6::boolean then interval '40 seconds' else interval '0 seconds' end where vehicle_id=$1",
      [vehicle, lat, lon, speed, heading, stale],
    );
    await db.exec("set role authenticated");
  };
  let c = await get();
  assert.equal(c.mode, "automatic");
  assert.equal(c.stopId, stops[1]);
  assert.equal(c.count, 1);
  assert.ok(!JSON.stringify(c).includes(passenger));
  assert.ok(!JSON.stringify(c).includes(driver));
  c = await get(stops[0]);
  assert.equal(c.stopId, stops[1]); // moving ignores manual
  await drive(24.8, 67.015, 10, 90);
  c = await get();
  assert.equal(c.stopId, stops[2]);
  assert.equal(c.count, 0);
  await drive(24.8, 67.005, 10, 270);
  assert.equal((await get()).mode, "uncertain");
  await drive(24.803, 67.005, 10, 90);
  assert.equal((await get()).mode, "uncertain");
  await drive(24.8, 67.005, 10, 90, true);
  assert.equal((await get()).mode, "uncertain");
  await drive(24.8, 67.0101, 0.1, 90);
  c = await get();
  assert.equal(c.mode, "parked");
  assert.equal(c.stopId, null);
  assert.equal((await get(stops[1])).stopId, stops[1]);
  assert.equal((await get(stops[3])).stopId, null);
  assert.equal((await get(stops[0])).stopId, null);
  await db.exec("reset role");
  await db.query(
    "insert into public.route_stops(route_id,stop_id,sequence,minutes_from_previous) values($1,$2,3,5)",
    [route, stops[3]],
  );
  await db.exec("set role authenticated");
  await drive(24.8, 67.017, 10, 90);
  assert.equal((await get()).mode, "uncertain"); // overlapping return chord
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    passenger,
  ]);
  await assert.rejects(get);
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    driver,
  ]);
  await db.query("update public.shifts set ended_at=now() where id=$1", [
    shift,
  ]);
  await db.exec("set role authenticated");
  await assert.rejects(get);
  await db.exec("reset role; set role anon");
  await assert.rejects(get);
  console.log(
    "PASS next-stop auto progression, reverse/off-route/stale/ambiguous suppression, parked nearby override, waiting aggregate, own shift privacy and expiry",
  );
} finally {
  await db.close();
}

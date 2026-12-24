// Migration 021: deleting an account removes that person's records only.
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { postgis } });
await db.waitReady;
const id = (n) => "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const admin = id(1), rider = id(2), driver = id(3), other = id(4), admin2 = id(5);
const source = "https://example.test/fixture";
const past = new Date(Date.now() - 60000).toISOString(), future = new Date(Date.now() + 3600000).toISOString();
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0] ?? {})[0];
const call = (name, args = []) => one(`select public.${name}(${args.map((_, i) => "$" + (i + 1)).join(",")})`, args);
const root = () => db.exec("reset role");
const as = async (who) => {
  await root();
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [who]);
  await db.exec("set role authenticated");
};
const count = async (table, where = "true", args = []) => Number(await one(`select count(*) from ${table} where ${where}`, args));
try {
  await db.exec("create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;create publication supabase_realtime;");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".sql")).sort()) await db.exec(await readFile(new URL(f, dir), "utf8"));
  for (const u of [admin, rider, driver, other]) await db.query("insert into auth.users values($1,'{}')", [u]);
  await db.query("update public.profiles set role='admin' where id=$1", [admin]);
  await as(admin);
  const route = await call("admin_create_route", ["Line", "east", source, past, false]);
  const a = await call("admin_create_stop", ["A", 24.86, 67.1, source, past]), b = await call("admin_create_stop", ["B", 24.87, 67.11, source, past]);
  await call("admin_append_route_stop", [route, a, 0]);
  await call("admin_append_route_stop", [route, b, 4]);
  await call("admin_set_fare", [route, 50, source, past, true]);
  await call("admin_publish_route", [route]);
  // Open all day whatever the time: the window crosses midnight.
  const [from, to] = Object.values((await db.query("select to_char(now() at time zone 'Asia/Karachi','HH24:MI') f,to_char((now() at time zone 'Asia/Karachi')-interval '2 minutes','HH24:MI') t")).rows[0]);
  await call("set_route_operating_rules", [route, from, to, "{0,1,2,3,4,5,6}", 6, source, past, future]);
  const bus = await call("admin_register_bus", [route, "BUS-1", true]);
  await call("assign_verified_driver", [driver, bus]);
  const point = JSON.stringify({ lat: 24.86, lon: 67.1 }), end = JSON.stringify({ lat: 24.87, lon: 67.11 });
  const start = () => call("start_transit_trip", [point, end, 100, future, "balanced", JSON.stringify([{ kind: "bus", route_id: route, boarding_stop: a, alighting_stop: b }])]);
  const wait = async (trip) => call("mark_waiting", [await one("select id from public.trip_legs where trip_id=$1", [trip]), null, 24.86, 67.1, 8]);
  // Each table the rider touches holds a row, and another rider has the same.
  await as(rider);
  const finished = await start();
  await call("cancel_transit_trip", [finished]);
  const trip = await start();
  await wait(trip);
  const token = await call("create_family_share", [trip, true, 30]);
  await call("publish_family_position", [trip, 24.86, 67.1, 8, new Date().toISOString()]);
  await call("consume_voice_quota", ["intent"]);
  await as(other);
  await wait(await start());
  await as(driver);
  const shift = await call("start_bus_shift", [bus]);
  assert.equal(await call("publish_vehicle_position", [shift, 24.86, 67.1, 8, 5, 45, new Date().toISOString()]), true);
  assert.equal(Number(await call("driver_waiting_count", [shift, a])), 2);
  await root();
  await db.query("insert into public.reward_ledger(trip_id,passenger_id,points) values($1,$2,10)", [finished, rider]);
  const revision = Number(await one("select revision from public.stop_wait_events"));

  await db.query("select set_config('request.jwt.claim.sub','',false)");
  await db.exec("set role anon");
  await assert.rejects(() => call("delete_my_account"), /permission denied/);
  await as(admin);
  await assert.rejects(() => call("delete_my_account"), /last admin/);

  await as(rider);
  await call("delete_my_account");
  assert.equal(await call("family_share_snapshot", [token]), null);
  await assert.rejects(start, /authenticated profile required/, "a leftover token cannot act");
  await root();
  assert.equal(await count("auth.users", "id=$1", [rider]), 0);
  assert.equal(await count("public.profiles", "id=$1", [rider]), 0);
  assert.equal(await count("public.voice_usage"), 0);
  for (const t of ["reward_ledger", "share_tokens", "trip_shared_positions"]) assert.equal(await count("public." + t), 0, t);
  for (const t of ["trips", "trip_legs", "waiting_intents"]) assert.equal(await count("public." + t), 1, t + " keeps the other rider");
  assert(Number(await one("select revision from public.stop_wait_events")) > revision, "driver screen is told to refresh");
  await as(driver);
  assert.equal(Number(await call("driver_waiting_count", [shift, a])), 1);

  await call("delete_my_account");
  await root();
  for (const t of ["shifts", "vehicle_positions", "driver_assignments"]) assert.equal(await count("public." + t), 0, t);
  assert.equal(await count("public.vehicles"), 1, "the bus itself stays");

  await db.query("insert into auth.users values($1,'{}')", [admin2]);
  await db.query("update public.profiles set role='admin' where id=$1", [admin2]);
  const audits = await count("public.audit_events");
  await as(admin);
  await call("delete_my_account");
  await root();
  assert.equal(await count("public.audit_events"), audits, "audit history stays");
  assert.equal(await count("public.audit_events", "actor_id is not null"), 0, "without the person");
  assert.equal(await count("public.routes", "active"), 1);
  // A new table that points at a profile must be handled here too.
  const { rows } = await db.query("select conrelid::regclass::text t from pg_constraint where contype='f' and confrelid='public.profiles'::regclass and confdeltype<>'c' order by 1");
  assert.deepEqual(rows.map((r) => r.t), ["audit_events", "driver_assignments", "reward_ledger", "shifts", "trips", "waiting_intents"]);
  console.log("PASS account deletion removes one person's records, keeps others and anonymises the audit trail");
} finally {
  await db.close();
}

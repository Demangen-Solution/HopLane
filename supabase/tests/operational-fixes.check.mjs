// Migrations 019 and 020: overnight service, clear shift errors, closed legs,
// guidance audit and the shared voice allowance.
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { postgis } });
await db.waitReady;
const id = (n) => "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const admin = id(1), rider = id(2), driver = id(3), other = id(4);
const source = "https://example.test/fixture";
const past = new Date(Date.now() - 60000).toISOString(), future = new Date(Date.now() + 3600000).toISOString();
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0] ?? {})[0];
const call = (name, args = []) => one(`select public.${name}(${args.map((_, i) => "$" + (i + 1)).join(",")})`, args);
const as = async (who) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [who]);
  await db.exec("set role authenticated");
};
try {
  await db.exec("create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;create publication supabase_realtime;");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".sql")).sort()) await db.exec(await readFile(new URL(f, dir), "utf8"));
  for (const u of [admin, rider, driver, other]) await db.query("insert into auth.users values($1,'{}')", [u]);
  await db.query("update public.profiles set role='admin' where id=$1", [admin]);

  // 2026-12-25 is a Friday (5). Service starts Friday 18:00 and ends Saturday 01:00.
  const open = (at, from = "18:00", to = "01:00", days = "{5}") => one("select public.route_in_service($1,$2,$3,$4)", [from, to, days, at + "+05"]);
  assert.equal(await open("2026-12-25 17:59"), false);
  assert.equal(await open("2026-12-25 18:00"), true);
  assert.equal(await open("2026-12-26 00:59"), true);
  assert.equal(await open("2026-12-26 01:00"), false);
  assert.equal(await open("2026-12-25 00:30"), false, "Thursday night is not a service day");
  assert.equal(await open("2026-12-27 00:30", "18:00", "01:00", "{6}"), true, "Saturday night runs into Sunday");
  assert.equal(await open("2026-12-25 12:00", "06:00", "22:00"), true);
  assert.equal(await open("2026-12-25 22:00", "06:00", "22:00"), false);

  await as(admin);
  const route = await call("admin_create_route", ["Night", "east", source, past, false]);
  const a = await call("admin_create_stop", ["A", 24.86, 67.1, source, past]), b = await call("admin_create_stop", ["B", 24.87, 67.11, source, past]);
  await call("admin_append_route_stop", [route, a, 0]);
  await call("admin_append_route_stop", [route, b, 4]);
  await call("admin_set_fare", [route, 50, source, past, true]);
  await call("admin_publish_route", [route]);
  const rules = (from, to) => call("set_route_operating_rules", [route, from, to, "{0,1,2,3,4,5,6}", 6, source, past, future]);
  await assert.rejects(() => rules("10:00", "10:00"));
  // A window opening now and closing one minute earlier tomorrow always crosses midnight.
  const [from, to] = Object.values((await db.query("select to_char(now() at time zone 'Asia/Karachi','HH24:MI') f,to_char((now() at time zone 'Asia/Karachi')-interval '2 minutes','HH24:MI') t")).rows[0]);
  await rules(from, to);
  await as(rider);
  assert.equal((await call("get_route_catalogue")).routes.length, 1);

  const point = JSON.stringify({ lat: 24.86, lon: 67.1 });
  const trip = await call("start_transit_trip", [point, point, 100, future, "balanced", JSON.stringify([{ kind: "walk" }, { kind: "bus", route_id: route, boarding_stop: a, alighting_stop: b }])]);
  await call("cancel_transit_trip", [trip]);
  assert.deepEqual((await db.query("select distinct status from public.trip_legs where trip_id=$1", [trip])).rows, [{ status: "cancelled" }]);

  await as(admin);
  const bus1 = await call("admin_register_bus", [route, "BUS-1", true]), bus2 = await call("admin_register_bus", [route, "BUS-2", true]);
  for (const [d, v] of [[driver, bus1], [driver, bus2], [other, bus1]]) await call("assign_verified_driver", [d, v]);
  await as(driver);
  const shift = await call("start_bus_shift", [bus1]);
  assert.equal(await call("start_bus_shift", [bus1]), shift, "restarting the same bus resumes it");
  await assert.rejects(() => call("start_bus_shift", [bus2]), /already on shift/);
  await as(other);
  await assert.rejects(() => call("start_bus_shift", [bus1]), /already on shift/);
  await as(driver);
  await call("stop_bus_shift", [shift]);
  assert.ok(await call("start_bus_shift", [bus2]));

  await as(admin);
  const leg = (f, t) => JSON.stringify([{ kind: "ride", mode: "chingchi", from: f, to: t, stops: ["S"], farePkr: 10, minutes: 9, sourceUrl: source }]);
  await assert.rejects(() => call("publish_shared_guidance", ["Test A", " test a ", leg("Test A", "test a"), source, future]), /invalid guidance/);
  const guidance = await call("publish_shared_guidance", ["Test A", "Test B", leg("Test A", "Test B"), source, future]);
  await call("unpublish_shared_guidance", [guidance]);
  assert.deepEqual((await db.query("select action from public.audit_events where entity_id=$1 order by id", [guidance])).rows.map((r) => r.action), ["publish_shared_guidance", "unpublish_shared_guidance"]);

  await as(rider);
  for (let i = 0; i < 5; i++) assert.equal(await call("consume_voice_quota", ["intent"]), true);
  assert.equal(await call("consume_voice_quota", ["intent"]), false);
  assert.equal(await call("consume_voice_quota", ["audio"]), true, "each kind has its own allowance");
  await assert.rejects(() => call("consume_voice_quota", ["other"]));
  await assert.rejects(() => db.query("select * from public.voice_usage"));
  await as(driver);
  assert.equal(await call("consume_voice_quota", ["intent"]), true, "one person cannot spend another's minute");
  await db.exec("reset role");
  await db.query("insert into public.voice_usage(user_id,kind,used_at) select $1,'intent',now()-interval '1 hour' from generate_series(1,1000)", [other]);
  await as(admin);
  assert.equal(await call("consume_voice_quota", ["intent"]), false, "shared daily cap");
  await db.exec("reset role;update public.voice_usage set used_at=now()-interval '2 days'");
  await as(admin);
  assert.equal(await call("consume_voice_quota", ["intent"]), true);
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub','',false)");
  await db.exec("set role anon");
  await assert.rejects(() => call("consume_voice_quota", ["intent"]));
  console.log("PASS overnight service, open-shift reason, cancelled legs, guidance audit and shared voice allowance");
} finally {
  await db.close();
}

// Migration 027: the admin list of routes, buses and drivers.
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { postgis } });
await db.waitReady;
const id = (n) => "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const admin = id(1), rider = id(2), other = id(3);
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0] ?? {})[0];
const root = () => db.exec("reset role");
const as = async (who) => {
  await root();
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [who]);
  await db.exec(`set role ${who ? "authenticated" : "anon"}`);
};
const call = (name, ...args) => one(`select public.${name}(${args.map((_, i) => "$" + (i + 1))})`, args);
const fleet = () => call("admin_fleet");
try {
  await db.exec("create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;create publication supabase_realtime;alter default privileges in schema public grant execute on functions to anon,authenticated;alter default privileges in schema public grant all on tables to anon,authenticated;");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".sql")).sort()) await db.exec(await readFile(new URL(f, dir), "utf8"));
  for (const u of [admin, rider, other]) await db.query("insert into auth.users values($1,'{}')", [u]);
  await db.query("update public.profiles set role='admin' where id=$1", [admin]);

  await as(rider);
  for (const [name, ...args] of [["admin_fleet"], ["admin_find_people", "Pas"], ["admin_set_bus_active", id(9), true], ["admin_unassign_driver", rider, id(9)], ["admin_unpublish_route", id(9)], ["admin_rename_route", id(9), "a", "b"], ["admin_remove_last_stop", id(9)]])
    await assert.rejects(call(name, ...args), /admin required/, name);
  await assert.rejects(call("admin_end_shifts", id(9), null), /permission denied/);
  await as(admin);
  assert.deepEqual(await fleet(), { routes: [], stops: [] });
  const route = await call("admin_create_route", "Shuttle", "Campus", null, null, true);
  for (const [i, name] of ["Gate", "Library", "Hostel"].entries()) {
    const stop = await call("admin_create_stop", name, 24.9 + i / 100, 67.1, null, null);
    await call("admin_append_route_stop", route, stop, i ? 5 : 0);
  }
  await call("admin_remove_last_stop", route);
  await call("admin_rename_route", route, "Campus shuttle", "North");
  await call("admin_set_fare", route, 30, null, null, true);
  await call("admin_publish_route", route);
  await assert.rejects(call("admin_remove_last_stop", route), /draft route required/);
  await assert.rejects(call("admin_rename_route", route, "x", "y"), /draft route required/);
  const bus = await call("admin_register_bus", route, "BUS-1", true);
  await assert.rejects(call("admin_find_people", "P"), /two letters/);
  assert.equal((await call("admin_find_people", "passen")).length, 3);
  await call("assign_verified_driver", rider, bus);
  await as(rider);
  await call("start_bus_shift", bus);
  await as(admin);
  let [r] = (await fleet()).routes;
  assert.deepEqual([r.name, r.active, r.fare, r.stops.map((s) => s.name)], ["Campus shuttle", true, 30, ["Gate", "Library"]]);
  assert.equal(r.buses[0].onShift, true);
  assert.deepEqual(r.buses[0].drivers.map((d) => d.id), [rider]);
  await assert.rejects(call("admin_unpublish_route", route), /on shift/);
  await call("admin_unassign_driver", rider, bus);
  await assert.rejects(call("admin_unassign_driver", rider, bus), /assignment not found/);
  [r] = (await fleet()).routes;
  assert.deepEqual([r.buses[0].onShift, r.buses[0].drivers], [false, []], "taking the driver off ends the shift");
  await as(rider);
  await assert.rejects(call("start_bus_shift", bus), /assignment required/);
  await as(admin);
  await call("admin_set_bus_active", bus, false);
  const twin = await call("admin_register_bus", route, "bus-1", true);
  await assert.rejects(call("admin_set_bus_active", bus, true), /already registered/);
  await call("admin_set_bus_active", twin, false);
  await call("admin_set_bus_active", bus, true);
  await root();
  const trip = await one("insert into public.trips(passenger_id,origin,destination,status) values($1,'{}','{}','active') returning id", [other]);
  await db.query("insert into public.trip_legs(trip_id,sequence,kind,route_id) values($1,0,'bus',$2)", [trip, route]);
  await as(admin);
  await assert.rejects(call("admin_unpublish_route", route), /a trip is using/);
  await root();
  await db.query("update public.trips set status='cancelled' where id=$1", [trip]);
  await as(admin);
  await call("admin_unpublish_route", route);
  assert.equal((await fleet()).routes[0].active, false);
  console.log("PASS the admin list, bus and driver changes, and taking a route offline");
} finally {
  await db.close();
}

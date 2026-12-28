// Migration 025: waiting times and sightings from riders' taps.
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
const wait = (stop = "Saddar", route = "bus:W-11", towards = "Tower") => one("select public.start_bus_wait($1,$2,$3)", [route, towards, stop]);
const board = (id = null, stop = "Saddar", route = "bus:W-11", towards = "Tower") => db.query("select public.board_bus($1,$2,$3,$4)", [route, towards, stop, id]);
const times = (route = "bus:W-11", towards = "Tower") => one("select public.bus_times($1,$2)", [route, towards]);
/** A finished wait in the past, straight into the table. */
const past = (who, minutes, { route = "bus:W-11", ago = "1 day" } = {}) =>
  db.query("insert into public.bus_waits(rider_id,route,towards,stop,started_at,boarded_at) values($1,$2,'Tower','Saddar',now()-$3::interval,now()-$3::interval+make_interval(mins=>$4))", [who, route, ago, minutes]);
try {
  await db.exec("create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;create publication supabase_realtime;alter default privileges in schema public grant execute on functions to anon,authenticated;alter default privileges in schema public grant all on tables to anon,authenticated;");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".sql")).sort()) await db.exec(await readFile(new URL(f, dir), "utf8"));
  for (const u of [admin, rider, other]) await db.query("insert into auth.users values($1,'{}')", [u]);
  await db.query("update public.profiles set role='admin' where id=$1", [admin]);

  await as(rider);
  assert.deepEqual(await times(), { wait: null, seen: [] });
  await assert.rejects(db.query("select * from public.bus_waits"), /permission denied/);
  await assert.rejects(db.query("select public.check_bus_wait($1)", [rider]), /permission denied/);
  await assert.rejects(wait(""), /check constraint/);
  let id1 = await wait("Numaish");
  const id2 = await wait();
  await root();
  assert.equal(Number(await one("select count(*) from public.bus_waits")), 1, "a new wait replaces the open one");
  await db.query("update public.bus_waits set started_at=now()-interval '12 minutes'");
  await as(other);
  await db.query("select public.stop_bus_wait($1)", [id2]);
  await board(id2);
  await as(rider);
  assert.equal((await times()).seen.length, 1, "someone else's tap neither ends nor uses this wait");
  await board(id2);
  await root();
  assert.deepEqual((await db.query("select waited,round(extract(epoch from boarded_at-started_at)/60)::int m from public.bus_waits where rider_id=$1", [rider])).rows, [{ waited: true, m: 12 }]);
  await as(rider);
  assert.equal((await times()).wait, null, "one waiting rider is not enough");
  assert.equal((await times("bus:W-11", "Surjani")).seen.length, 0, "the other direction has no sighting");
  await as(admin);
  const seen = (await times()).seen;
  assert.deepEqual(seen.map((s) => s.stop), ["Saddar"]);
  assert(!JSON.stringify(seen).includes(rider), "names nobody");

  // A forgotten wait counts as a boarding only; giving up leaves nothing.
  id1 = await wait();
  await root();
  await db.query("update public.bus_waits set started_at=now()-interval '3 hours' where id=$1", [id1]);
  await as(admin);
  await board(id1);
  await root();
  assert.equal(await one("select waited from public.bus_waits where id=$1", [id1]), false);
  await as(admin);
  id1 = await wait();
  await db.query("select public.stop_bus_wait($1)", [id1]);
  await root();
  assert.equal(Number(await one("select count(*) from public.bus_waits where id=$1", [id1])), 0);

  // Three riders make a range; a flood from one of them doesn't move it far.
  await db.exec("delete from public.bus_waits");
  for (const who of [rider, other, admin]) await past(who, 10);
  await past(admin, 20);
  for (let i = 0; i < 30; i++) await past(rider, 100, { ago: `${i + 5} days` });
  await as(rider);
  let { wait: usual } = await times();
  assert.equal(usual.riders, 3);
  assert.equal(usual.near, true);
  assert.equal(usual.low, 10);
  await root();
  await db.exec("delete from public.bus_waits");
  for (const [who, m] of [[rider, 10], [other, 12], [admin, 14]]) await past(who, m, { ago: "36 hours" });
  await as(rider);
  usual = (await times()).wait;
  assert.deepEqual(usual, { low: 11, high: 13, riders: 3, near: false }, "another time of day is used, and said so");
  await root();
  await db.exec("update public.bus_waits set started_at=started_at-interval '61 days',boarded_at=boarded_at-interval '61 days'");
  await as(rider);
  assert.equal((await times()).wait, null, "old waits don't count");
  for (let i = 0; i < 40; i++) await board();
  await assert.rejects(board(), /daily wait limit/);
  await as("");
  await assert.rejects(times(), /permission denied/);
  await as(rider);
  await db.query("select public.delete_my_account()");
  await root();
  assert.equal(Number(await one("select count(*) from public.bus_waits where rider_id=$1", [rider])), 0);
  console.log("PASS waiting times, sightings, limits and privacy");
} finally {
  await db.close();
}

// Migration 022: points for reported trips follow the server's clock and daily limit.
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { postgis } });
await db.waitReady;
const id = (n) => "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const rider = id(2), other = id(3);
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0] ?? {})[0];
const root = () => db.exec("reset role");
const as = async (who) => {
  await root();
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [who]);
  await db.exec("set role authenticated");
};
const start = (a = "Tower", b = "Saddar") => one("select public.start_listed_trip($1,$2)", [a, b]);
const finish = (trip) => one("select public.complete_listed_trip($1)", [trip]);
const total = () => one("select public.my_points()");
const ago = async (trip, time) => { await root(); await db.query("update public.listed_trips set started_at=now()-$2::interval where id=$1", [trip, time]); await as(rider); };
try {
  await db.exec("create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;create publication supabase_realtime;");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".sql")).sort()) await db.exec(await readFile(new URL(f, dir), "utf8"));
  for (const u of [rider, other]) await db.query("insert into auth.users values($1,'{}')", [u]);
  await as(rider);
  assert.equal(await finish(await start()), 0, "tapping through at once earns nothing");
  let trip = await start();
  await ago(trip, "20 minutes");
  assert.equal(await finish(trip), 10);
  assert.equal(await finish(trip), 10, "asking twice gives the same answer");
  assert.equal(await total(), 10, "and counts once");
  await as(other);
  await assert.rejects(finish(trip), /trip not found/);
  assert.equal(await total(), 0);
  await as(rider);
  trip = await start();
  await ago(trip, "7 hours");
  assert.equal(await finish(trip), 0, "a forgotten trip earns nothing");
  const old = await start();
  await start("A", "B");
  await assert.rejects(finish(old), /trip not found/, "a new trip replaces the open one");
  for (let i = 0; i < 5; i++) { trip = await start(); await ago(trip, "20 minutes"); await finish(trip); }
  assert.equal(await total(), 40, "four trips a day");
  await assert.rejects(start("A", "A"), /two different stops/);
  await assert.rejects(db.query("select * from public.listed_trips"), /permission denied/);
  await assert.rejects(db.query("update public.listed_trips set points=1000"), /permission denied/);
  await as("");
  await assert.rejects(start(), /sign in required/);
  await root(); await db.exec("set role anon");
  await assert.rejects(total(), /permission denied/);
  await as(rider);
  await db.query("select public.delete_my_account()");
  await root();
  assert.equal(Number(await one("select count(*) from public.listed_trips")), 0, "deleting the account removes its trips");
  console.log("PASS listed trip points");
} finally {
  await db.close();
}

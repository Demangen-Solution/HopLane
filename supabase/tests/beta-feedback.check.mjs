// Migration 024: route reports, app errors and daily counts.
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
const report = (reason = "wrong_stops", note = null, route = "W-11") => db.query("select public.report_route($1,'Tower','Saddar',$2,$3)", [route, reason, note]);
const fail = (message = "boom") => db.query("select public.log_app_error($1,'at x','/plan','web','1.1.0')", [message]);
const overview = () => one("select public.admin_beta_overview()");
try {
  await db.exec("create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;create publication supabase_realtime;alter default privileges in schema public grant execute on functions to anon,authenticated;alter default privileges in schema public grant all on tables to anon,authenticated;");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".sql")).sort()) await db.exec(await readFile(new URL(f, dir), "utf8"));
  for (const u of [admin, rider, other]) await db.query("insert into auth.users values($1,'{}')", [u]);
  await db.query("update public.profiles set role='admin' where id=$1", [admin]);

  await as(rider);
  await report();
  await report("other", "  Turns at Numaish  ");
  await assert.rejects(report("other", "   "), /note required/);
  await assert.rejects(report("rude"), /check constraint/);
  await assert.rejects(report("other", "x".repeat(501)), /check constraint/);
  await assert.rejects(report("wrong_fare", null, ""), /check constraint/);
  await db.query("select public.mark_active()");
  await db.query("select public.mark_active()");
  await fail();
  await fail();
  await db.query("select public.start_listed_trip('Tower','Saddar')");
  for (const t of ["route_reports", "app_errors", "active_days"]) {
    await assert.rejects(db.query("select * from public." + t), /permission denied/, t);
    await assert.rejects(db.query("delete from public." + t), /permission denied/, t);
  }
  await assert.rejects(overview(), /admin required/);
  await assert.rejects(db.query("select public.admin_close_report($1)", [id(9)]), /admin required/);
  for (let i = 0; i < 18; i++) await report();
  await assert.rejects(report(), /daily report limit/);

  // Signed out: a crash can be reported, nothing else.
  await as("");
  await fail("sign-in failed");
  await fail("  ");
  for (const call of ["report_route('a','b','c','other','d')", "mark_active()", "admin_beta_overview()", `admin_close_report('${id(9)}')`])
    await assert.rejects(db.query("select public." + call), /permission denied/, call);

  await as(other);
  await db.query("select public.mark_active()");
  await root();
  await db.query("insert into public.active_days values((now() at time zone 'Asia/Karachi')::date-1,$1),((now() at time zone 'Asia/Karachi')::date-91,$1)", [rider]);
  await as(admin);
  let view = await overview();
  assert.equal(view.days.length, 7);
  assert.equal(view.days[0].people, 2);
  assert.equal(view.days[0].trips, 1);
  assert.equal(view.days[0].errors, 3);
  assert.equal(view.days[1].people, 1);
  assert.equal(view.week_people, 2);
  assert.equal(view.returning_people, 1, "one of them came on two days");
  assert.deepEqual(view.top_trips, [{ origin: "Tower", destination: "Saddar", trips: 1 }]);
  assert.equal(view.open_reports, 20);
  assert(!JSON.stringify(view).includes(rider), "the overview names nobody");
  assert.equal(view.errors.find((e) => e.message === "boom").times, 2);
  const noted = view.reports.find((r) => r.note);
  assert.equal(noted.note, "Turns at Numaish");
  await db.query("select public.admin_close_report($1)", [noted.id]);
  await assert.rejects(db.query("select public.admin_close_report($1)", [noted.id]), /open report not found/);
  assert.equal((await overview()).open_reports, 19);

  // The hourly cap holds and old rows go.
  await root();
  await db.exec("update public.app_errors set created_at=now()-interval '31 days'");
  await as("");
  for (let i = 0; i < 105; i++) await fail("flood");
  await root();
  assert.equal(Number(await one("select count(*) from public.app_errors")), 100);
  await as(rider);
  await db.query("select public.mark_active()");
  await db.query("select public.delete_my_account()");
  await root();
  assert.equal(Number(await one("select count(*) from public.route_reports")), 0);
  assert.equal(Number(await one("select count(*) from public.active_days")), 1, "only the other rider's day is left");
  console.log("PASS route reports, app errors, daily counts and the admin overview");
} finally {
  await db.close();
}

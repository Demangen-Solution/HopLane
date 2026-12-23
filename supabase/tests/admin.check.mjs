import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const pg = new PGlite({ extensions: { postgis } });
await pg.waitReady;
const admin = "00000000-0000-0000-0000-000000000001",
  driver = "00000000-0000-0000-0000-000000000002",
  passenger = "00000000-0000-0000-0000-000000000003";
async function as(uid) {
  await pg.exec("reset role");
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]);
  await pg.exec("set role authenticated");
}
const call = (name, args) =>
  pg.query(
    "select public." +
      name +
      "(" +
      args.map((_, i) => "$" + (i + 1)).join(",") +
      ") id",
    args,
  );
async function id(name, args) {
  return (await call(name, args)).rows[0].id;
}
async function deny(name, args) {
  await assert.rejects(() => call(name, args));
}
try {
  await pg.exec(
    "create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;",
  );
  for (const file of [
    "001_core.sql",
    "002_driver_sessions.sql",
    "009_admin_operations.sql",
  ])
    await pg.exec(
      await readFile(new URL("../migrations/" + file, import.meta.url), "utf8"),
    );
  for (const uid of [admin, driver, passenger])
    await pg.query("insert into auth.users values($1,'{}')", [uid]);
  await pg.query("update public.profiles set role='admin' where id=$1", [
    admin,
  ]);
  await as(passenger);
  await deny("admin_create_route", ["Fake", "east", null, null, true]);
  await deny("admin_create_stop", ["Fake", 24.86, 67.1, null, null]);
  await deny("admin_publish_route", [admin]);
  await deny("admin_register_bus", [admin, "Fake", true]);
  await deny("admin_append_route_stop", [admin, driver, 0]);
  await deny("admin_set_fare", [admin, 40, null, null, true]);
  console.log("PASS all six admin writes reject a normal passenger");
  await as(admin);
  await deny("admin_create_route", ["Real", "east", null, null, false]);
  await deny("admin_create_stop", ["Invalid", 91, 67.1, null, null]);
  const route = await id("admin_create_route", [
    "Demo Route",
    "east",
    null,
    null,
    true,
  ]);
  const a = await id("admin_create_stop", ["Demo A", 24.86, 67.1, null, null]);
  const b = await id("admin_create_stop", ["Demo B", 24.87, 67.11, null, null]);
  await deny("admin_publish_route", [route]);
  await deny("admin_register_bus", [route, "Demo Bus", true]);
  await as(passenger);
  assert.equal(
    (
      await pg.query("select count(*)::int n from public.routes where id=$1", [
        route,
      ])
    ).rows[0].n,
    0,
  );
  await as(admin);
  await deny("admin_append_route_stop", [route, a, 5]);
  assert.equal(await id("admin_append_route_stop", [route, a, 0]), 0);
  assert.equal(await id("admin_append_route_stop", [route, b, 4]), 1);
  await deny("admin_set_fare", [route, -1, null, null, true]);
  await call("admin_set_fare", [route, 50, null, null, true]);
  await call("admin_publish_route", [route]);
  await deny("admin_append_route_stop", [route, b, 5]);
  await deny("admin_set_fare", [route, 100, null, null, true]);
  console.log(
    "PASS validation, draft invisibility, ordered stops and publish gate; published route immutable",
  );
  await deny("admin_register_bus", [route, "Demo Bus", false]);
  const v = await id("admin_register_bus", [route, "Demo Bus", true]);
  await deny("admin_register_bus", [route, "demo bus", true]);
  await call("assign_verified_driver", [driver, v]);
  assert.equal(
    Number(
      (await pg.query("select count(*) n from public.audit_events")).rows[0].n,
    ),
    9,
  );
  await as(driver);
  assert.ok(await id("start_bus_shift", [v]));
  await as(passenger);
  assert.equal(
    Number(
      (await pg.query("select count(*) n from public.audit_events")).rows[0].n,
    ),
    0,
  );
  assert.equal(
    Number(
      (
        await pg.query("select count(*) n from public.routes where id=$1", [
          route,
        ])
      ).rows[0].n,
    ),
    1,
  );
  console.log(
    "PASS explicit bus verification, duplicate rejection, existing driver assignment/shift, admin-only audits",
  );
} finally {
  await pg.close();
}

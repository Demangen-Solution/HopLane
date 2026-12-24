// Exact migration regression for verified shared transport catalogue.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
const db=new PGlite({extensions:{postgis}});await db.waitReady;
const admin="00000000-0000-0000-0000-000000000001",passenger="00000000-0000-0000-0000-000000000002";
const leg=[{kind:"ride",mode:"chingchi",from:"Test A",to:"Test B",stops:["Test stop"],farePkr:10,minutes:9,sourceUrl:"https://example.test/time-fare-stops"}];
const payload=["Test A","Test B",JSON.stringify(leg),"https://example.test/route"];
const select=async()=> (await db.query("select public.find_shared_guidance('Test A','Test B','all') as route")).rows[0].route;
const publish=()=>db.query("select public.publish_shared_guidance($1,$2,$3::jsonb,$4,now()+interval '1 day') id",payload);
try {
 await db.exec(`create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;`);
 for(const f of ["001_core.sql","002_driver_sessions.sql","003_trip_api.sql","004_smart_stop.sql","005_realtime_events.sql","006_trip_progress.sql","007_trip_rewards.sql","008_family_share.sql"])
  await db.exec(await readFile(new URL("../migrations/"+f,import.meta.url),"utf8"));
 await db.exec(await readFile(new URL("../migrations/012_shared_transport_catalogue.sql",import.meta.url),"utf8"));
 await db.exec(await readFile(new URL("../migrations/018_unpublish_unknown_guidance.sql",import.meta.url),"utf8"));
 await db.query("insert into auth.users values($1,'{}'),($2,'{}')",[admin,passenger]);await db.query("update public.profiles set role='admin' where id=$1",[admin]);
 await db.exec("set role anon"); assert.deepEqual(await select(),[]); await assert.rejects(()=>publish()); await assert.rejects(()=>db.query("select * from public.shared_transport_journeys"));
 await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[passenger]);await db.exec("set role authenticated");await assert.rejects(()=>publish());
 await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);await db.exec("set role authenticated");const route=(await publish()).rows[0].id;
 await db.exec("reset role; set role anon"); const rows=await select();assert.equal(rows.length,1);assert.equal(rows[0].id,route);assert.equal(rows[0].legs[0].sourceUrl,leg[0].sourceUrl);
 assert.deepEqual((await db.query("select public.find_shared_guidance('Test A','Test B','shared-rickshaw') as rows")).rows[0].rows,[]);
 await db.exec("reset role");await db.query("update public.shared_transport_journeys set verified_at=now()-interval '3 days', expires_at=now()-interval '1 day' where id=$1",[route]);
 await db.exec("set role anon");assert.deepEqual(await select(),[]);await db.exec("reset role");
 await db.query("update public.shared_transport_journeys set verified_at=null,expires_at=now()+interval '1 day' where id=$1",[route]);
 await db.exec("set role anon");assert.deepEqual(await select(),[]);await db.exec("reset role");
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);await db.exec("set role authenticated");
 await db.query("select public.publish_shared_guidance($1,$2,$3::jsonb,$4,now()+interval '1 day',$5)",[...payload,route]);await db.query("select public.unpublish_shared_guidance($1)",[route]);await assert.rejects(()=>db.query("select public.unpublish_shared_guidance($1)",[passenger]),/unknown guidance/);
 await db.exec("reset role;set role anon");assert.deepEqual(await select(),[]);
 console.log("PASS: migration 012, admin-only curate/revoke, public verified read, mode filter, unverified/expired/empty fail closed");
} finally {await db.close();}

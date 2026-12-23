import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const db=new PGlite({extensions:{postgis}});await db.waitReady;
const admin="00000000-0000-0000-0000-000000000001",passenger="00000000-0000-0000-0000-000000000002";
const source="https://example.test/fixture";const past=new Date(Date.now()-60000).toISOString(),future=new Date(Date.now()+3600000).toISOString();
const call=async(n,args=[]) => (await db.query("select public."+n+"("+args.map((_,i)=>"$"+(i+1)).join(",")+") result",args)).rows[0].result;
const as=async(id)=>{await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec("set role authenticated")};
try {
 await db.exec("create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;");
 for(const f of ["001_core.sql","002_driver_sessions.sql","003_trip_api.sql","009_admin_operations.sql","010_route_catalogue.sql"]) await db.exec(await readFile(new URL("../migrations/"+f,import.meta.url),"utf8"));
 for(const id of [admin,passenger])await db.query("insert into auth.users values($1,'{}')",[id]);await db.query("update public.profiles set role='admin' where id=$1",[admin]);
 await as(admin);const route=await call("admin_create_route",["Verified fixture","east",source,past,false]);
 const a=await call("admin_create_stop",["A",24.86,67.1,source,past]),b=await call("admin_create_stop",["B",24.87,67.11,source,past]);
 await call("admin_append_route_stop",[route,a,0]);await call("admin_append_route_stop",[route,b,4]);await call("admin_set_fare",[route,50,source,past,true]);await call("admin_publish_route",[route]);
 await as(passenger);assert.equal((await call("get_route_catalogue")).routes.length,0);
 await assert.rejects(()=>call("set_route_operating_rules",[route,"00:00","23:59:59","{0,1,2,3,4,5,6}",6,source,past,future]));
 await as(admin);await call("set_route_operating_rules",[route,"00:00","23:59:59","{0,1,2,3,4,5,6}",6,source,past,future]);
 await as(passenger);const cat=await call("get_route_catalogue");assert.equal(cat.routes.length,1);assert.equal(cat.stops.length,2);assert.equal(cat.routes[0].farePkr,50);assert.deepEqual(cat.routes[0].stopIds,[a,b]);
 const o={lat:24.86,lon:67.1},d={lat:24.87,lon:67.11},legs=JSON.stringify([{kind:"bus",route_id:route,boarding_stop:a,alighting_stop:b}]);
 await assert.rejects(()=>call("start_transit_trip",[o,d,40,future,"balanced",legs]));
 await assert.rejects(()=>call("start_transit_trip_internal",[o,d,100,future,"balanced",legs]));
 const trip=await call("start_transit_trip",[o,d,100,future,"balanced",legs]);assert.ok(trip);
 await assert.rejects(()=>call("start_transit_trip",[o,d,100,future,"balanced",legs]));
 await call("cancel_transit_trip",[trip]);
 await db.exec("reset role");await db.query("update public.stops set active=false where id=$1",[b]);await as(passenger);assert.equal((await call("get_route_catalogue")).routes.length,0);await assert.rejects(()=>call("start_transit_trip",[o,d,100,future,"balanced",legs]));
 console.log("PASS verified operating catalogue, passenger cannot set rules or bypass wrapper, budget enforced and inactive stops rejected");
}finally{await db.close()}

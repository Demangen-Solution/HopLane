import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const db=new PGlite({extensions:{postgis}});await db.waitReady;
try{
 await db.exec("create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;create publication supabase_realtime;");
 const dir=new URL("../migrations/",import.meta.url);
 const migrations=(await readdir(dir)).filter(x=>/^\d{3}_.+\.sql$/.test(x)).sort();
 assert.equal(migrations.length,14);
 for(const file of migrations)await db.exec(await readFile(new URL(file,dir),"utf8"));
 const required=["start_transit_trip","get_route_catalogue","get_active_trip_context","get_bus_eta_context","create_family_share","publish_shared_guidance","find_shared_guidance","driver_waiting_count"];
 const {rows}=await db.query("select proname from pg_proc join pg_namespace on pg_namespace.oid=pronamespace where nspname='public'");
 for(const f of required)assert.ok(rows.some(r=>r.proname===f),f+" missing");
 const {rows:pubs}=await db.query("select tablename from pg_publication_tables where pubname='supabase_realtime'");
 assert.deepEqual(new Set(pubs.map(r=>r.tablename)),new Set(["vehicle_positions","stop_wait_events"]));
 const {rows:acl}=await db.query("select has_function_privilege('anon','public.get_bus_eta_context(uuid)','EXECUTE') anon_eta,has_function_privilege('authenticated','public.start_transit_trip_internal(jsonb,jsonb,int,timestamptz,text,jsonb)','EXECUTE') internal_trip,has_function_privilege('anon','public.family_share_snapshot(text)','EXECUTE') family_view");
 assert.deepEqual(acl[0],{anon_eta:false,internal_trip:false,family_view:true});
 console.log("PASS all "+migrations.length+" migrations applied in order, scoped publications and privilege boundaries");
}finally{await db.close()}

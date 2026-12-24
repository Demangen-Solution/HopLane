import {PGlite} from '@electric-sql/pglite';
import {postgis} from '@electric-sql/pglite-postgis';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite({extensions:{postgis}});await db.waitReady;
const passenger='00000000-0000-0000-0000-000000000001',driver='00000000-0000-0000-0000-000000000002';
const query=async(sql,args=[])=>(await db.query(sql,args)).rows;
const as=async(uid)=>{await db.exec('reset role');await query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role authenticated');};
const count=async()=>Number((await query('select count(*) n from public.vehicle_positions'))[0].n);
try {
 await db.exec("create schema auth;create schema extensions;create role anon;create role authenticated;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth,extensions to authenticated;grant execute on function auth.uid() to authenticated;alter default privileges in schema public grant execute on functions to anon,authenticated;");
 const dir=new URL('../migrations/',import.meta.url);for(const f of (await readdir(dir)).filter(f=>/^\d{3}_.+\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await query("insert into auth.users values($1,'{}'),($2,'{}')",[passenger,driver]);await query("update public.profiles set role='driver' where id=$1",[driver]);
 const route=(await query("insert into public.routes(name,direction) values('Dummy bus','East') returning id"))[0].id;
 const bus=(await query("insert into public.vehicles(route_id,label,verified) values($1,'Test bus',true) returning id",[route]))[0].id;
 await query('insert into public.driver_assignments(driver_id,vehicle_id) values($1,$2)',[driver,bus]);
 const shift=(await query("insert into public.shifts(driver_id,vehicle_id,starts_at,expires_at) values($1,$2,now()-interval '2 hours',now()+interval '1 hour') returning id",[driver,bus]))[0].id;
 // A stale fix is readable during a valid lease, allowing explicit offline display.
 await query("insert into public.vehicle_positions(vehicle_id,route_id,lat,lon,accuracy_m,observed_at) values($1,$2,24.8,67,8,now()-interval '5 minutes')",[bus,route]);
 await as(passenger);assert.equal(await count(),1);
 await db.exec('reset role');await query("update public.shifts set expires_at=now()-interval '1 minute' where id=$1",[shift]);
 await as(passenger);assert.equal(await count(),0,'expired shift must hide a retained last GPS fix');
 await db.exec('reset role');await query("update public.shifts set expires_at=now()+interval '1 hour' where id=$1",[shift]);
 await query('update public.driver_assignments set active=false where vehicle_id=$1',[bus]);await as(passenger);assert.equal(await count(),0,'revoked assignment must hide GPS');
 await db.exec('reset role');await query('update public.driver_assignments set active=true where vehicle_id=$1',[bus]);await query("update public.profiles set role='passenger' where id=$1",[driver]);await as(passenger);assert.equal(await count(),0,'driver role revocation must hide GPS');
 await db.exec('reset role');await query("update public.profiles set role='driver' where id=$1",[driver]);await query("update public.shifts set starts_at=now()-interval '1 minute' where id=$1",[shift]);await as(passenger);assert.equal(await count(),0,'prior-shift GPS fix must be hidden');
 await db.exec('reset role');await query('update public.vehicle_positions set observed_at=now() where vehicle_id=$1',[bus]);await as(passenger);assert.equal(await count(),1);
 await db.exec('reset role');await query('update public.shifts set ended_at=now() where id=$1',[shift]);await as(passenger);assert.equal(await count(),0,'explicit shift end must hide GPS even if row retained');
 await db.exec('reset role');assert.equal(await count(),1,'visibility test must not rely on deleting fixture');
 await db.exec('set role anon');await assert.rejects(()=>query('select * from public.vehicle_positions'));
 console.log('PASS only active verified assignment lease can expose GPS, active stale fix labeled offline still available');
}finally{await db.close();}

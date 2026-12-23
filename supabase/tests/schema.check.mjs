import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { postgis } from '@electric-sql/pglite-postgis';
export async function fixture(migrations=['001_core.sql']) {
 const db = new PGlite({ extensions: { postgis } });
 await db.waitReady;
 await db.exec(`create schema auth; create schema extensions; create role anon; create role authenticated; create table auth.users(id uuid primary key,raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth,extensions to authenticated; grant execute on function auth.uid() to authenticated;`);
 for(const f of migrations) await db.exec(await readFile(new URL(`../migrations/${f}`,import.meta.url),'utf8'));
 return db;
}
const ids=['00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002'];
test('migrations run; user metadata cannot grant roles and profiles are isolated', async()=>{const db=await fixture();try{for(const id of ids)await db.query("insert into auth.users(id,raw_user_meta_data) values($1,'{\"display_name\":\"Same Name\",\"role\":\"admin\"}')",[id]);assert.equal((await db.query("select count(*)::int n from public.profiles where role='passenger'")).rows[0].n,2);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[0]]);await db.exec('set role authenticated');assert.equal((await db.query('select count(*)::int n from public.profiles')).rows[0].n,1);await assert.rejects(()=>db.query("update public.profiles set role='admin'"));}finally{await db.close()}});

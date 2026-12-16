// Run against a disposable PostgreSQL-compatible database, never production.
// npm run test:rls
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db=new PGlite();
await db.exec(`
  create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to authenticated;
  grant execute on function auth.uid() to authenticated;
`);
await db.exec(await readFile('docs/SUPABASE_INSTALLER_FIRST_SCHEMA.sql','utf8'));
// Existing installations must be fixable, and migration must be repeatable.
await db.exec(await readFile('docs/SUPABASE_SECURITY_MIGRATION.sql','utf8'));
await db.exec(await readFile('docs/SUPABASE_SECURITY_MIGRATION.sql','utf8'));
await db.exec('grant select,insert,update,delete on all tables in schema public to authenticated');
const id=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const user=id(1),other=id(2),tenant=id(3),foreignTenant=id(4),controller=id(5),foreignController=id(6),scene=id(7),schedule=id(8);
await db.exec(`
  insert into auth.users values ('${user}'),('${other}');
  insert into public.tenants (id,name,slug) values ('${tenant}','mine','mine'),('${foreignTenant}','other','other');
  insert into public.controllers (id,tenant_id,serial) values ('${controller}','${tenant}','ATEA-1'),('${foreignController}','${foreignTenant}','ATEA-2');
  set role authenticated;
  set request.jwt.claim.sub = '${user}';
`);
const reject=async sql=>{await assert.rejects(db.exec(sql));};
await reject(`insert into public.profiles(id,name,approved) values ('${user}','self approved',true)`);
await reject(`insert into public.profiles(id,name,role) values ('${user}','installer','installer')`);
await reject(`insert into public.profiles(id,name,tenant_id) values ('${user}','fake membership','${foreignTenant}')`);
await db.exec(`insert into public.profiles(id,name) values ('${user}','homeowner')`);
assert.equal((await db.query('select approved from public.profiles')).rows[0].approved,false);
assert.equal((await db.query('select * from public.tenants')).rows.length,0);
await reject(`insert into public.scenes(controller_id,owner_id,scene_key,name) values ('${controller}','${user}','bad','no access')`);
await db.exec(`reset role; insert into public.controller_memberships(controller_id,user_id,access_role) values ('${controller}','${user}','homeowner'); set role authenticated`);
assert.deepEqual((await db.query('select id from public.tenants')).rows,[{id:tenant}]);
await db.exec(`
  insert into public.scenes(id,controller_id,owner_id,scene_key,name) values ('${scene}','${controller}','${user}','morning','Morning');
  insert into public.schedules(id,controller_id,owner_id,name,local_time,days_mask) values ('${schedule}','${controller}','${user}','Wake','07:00',127);
`);
await reject(`insert into public.schedules(controller_id,owner_id,name,local_time,days_mask) values ('${foreignController}','${user}','Wrong roof','07:00',127)`);
await reject(`update public.scenes set controller_id='${foreignController}' where id='${scene}'`);
await db.exec(`set request.jwt.claim.sub='${other}'`);
assert.equal((await db.query('select * from public.scenes')).rows.length,0);
assert.equal((await db.query('select * from public.schedules')).rows.length,0);
await db.exec(`reset role; delete from public.controller_memberships where user_id='${user}'; set role authenticated; set request.jwt.claim.sub='${user}'`);
for(const table of ['tenants','controllers','scenes','schedules'])
  assert.equal((await db.query(`select * from public.${table}`)).rows.length,0,`${table} leaks after revocation`);
assert.equal((await db.query(`update public.scenes set name='revoked write' where id='${scene}' returning id`)).rows.length,0);
assert.equal((await db.query(`delete from public.schedules where id='${schedule}' returning id`)).rows.length,0);
await db.close();
console.log('PASS: profile escalation denied, tenant isolation, membership checks, revoked access, repeatable migration');

// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'

let db:PGlite
const admin='00000000-0000-4000-8000-000000000001',member='00000000-0000-4000-8000-000000000002',manager='00000000-0000-4000-8000-000000000003'
const squad1='10000000-0000-4000-8000-000000000001',squad2='10000000-0000-4000-8000-000000000002'
async function actor(id:string){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated')}
beforeAll(async()=>{
  db=new PGlite()
  await db.exec(`create role anon;create role authenticated;create role service_role;
    create schema auth;create schema storage;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner uuid,metadata jsonb);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$select string_to_array(name,'/')$$;
    grant usage on schema auth,storage to authenticated,anon;
    grant execute on all functions in schema auth,storage to authenticated,anon;
  `)
  const path=join(process.cwd(),'supabase/migrations')
  for(const name of readdirSync(path).filter(n=>n.endsWith('.sql')).sort()){
    const sql=readFileSync(join(path,name),'utf8').replace(/create extension if not exists "pgcrypto";/g,'').replace(/alter publication supabase_realtime add table [^;]+;/g,'')
    await db.exec(sql)
  }
  await db.exec(`insert into auth.users(id,email) values('${admin}','admin@example.com'),('${member}','member@example.com'),('${manager}','manager@example.com');
    update public.profiles set role='ADMIN' where id='${admin}';update public.profiles set role='SQUAD_MEMBER' where id='${member}';
    insert into public.squads(id,code,name) values('${squad1}','01','Alpha'),('${squad2}','02','Beta');
    insert into public.squad_members(squad_id,profile_id,member_name) values('${squad1}','${member}','Participante');
    insert into public.ideas(title,category,idea_type,squad_id,owner_name) values('Ideia Alpha','Teste','Process','${squad1}','Participante'),('Ideia Beta','Teste','Process','${squad2}','Outro');
    grant usage on schema public to authenticated;grant select,insert,update,delete on all tables in schema public to authenticated;
    grant usage,select on all sequences in schema public to authenticated;
  `)
},60000)
afterAll(async()=>{await db?.close()})
it('participants can only read their own Squad and cannot validate savings or promote themselves',async()=>{
  await actor(member)
  expect((await db.query('select title from public.ideas')).rows).toEqual([{title:'Ideia Alpha'}])
  expect((await db.query('select id from public.squads')).rows).toEqual([{id:squad1}])
  await expect(db.exec("update public.ideas set approved_saving=50 where title='Ideia Alpha'")).rejects.toThrow('Somente ADMIN')
  await db.exec("update public.profiles set role='ADMIN'")
  expect((await db.query<{role:string}>('select role from public.profiles')).rows[0].role).toBe('SQUAD_MEMBER')
})
it('managers have global read access and cannot edit program records',async()=>{
  await actor(manager)
  expect((await db.query('select id from public.ideas')).rows).toHaveLength(2)
  await db.exec("update public.ideas set title='Forbidden'")
  expect((await db.query("select id from public.ideas where title='Forbidden'")).rows).toHaveLength(0)
  expect((await db.query<{allowed:boolean}>('select public.part_volume_allowed(false) allowed')).rows[0].allowed).toBe(true)
  expect((await db.query<{allowed:boolean}>('select public.part_volume_allowed(true) allowed')).rows[0].allowed).toBe(false)
})
it('ADMIN can manage global records and financial validation',async()=>{
  await actor(admin)
  await db.exec("update public.ideas set approved_saving=100 where title='Ideia Beta'")
  expect((await db.query<{approved_saving:string}>("select approved_saving::text from public.ideas where title='Ideia Beta'")).rows[0].approved_saving).toBe('100.00')
})

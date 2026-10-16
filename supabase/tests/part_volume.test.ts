// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll,afterAll,describe,it,expect } from 'vitest'
import { partVolumeDemo } from '../../src/mocks/part-volume'
import { calculatePartAnnualVolume } from '../../src/lib/part-volume/calculations'
import type { PartVolumeData } from '../../src/types/part-volume'
let db:PGlite
const manager='00000000-0000-4000-8000-000000000001',viewer='00000000-0000-4000-8000-000000000002',member='00000000-0000-4000-8000-000000000003'
const admin='00000000-0000-4000-8000-000000000004'
const volumeTables=['part_volume_imports','part_volume_parts','part_volume_vehicle_configs','part_volume_applications','business_plan_entries','part_volume_mapping_rules']
async function actor(id:string,role='authenticated'){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec(`set role ${role}`)}
beforeAll(async()=>{
  db=new PGlite()
  await db.exec(`create role anon;create role authenticated;create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
    create table public.profiles(id uuid primary key,role text not null,active boolean not null default true);
    insert into public.profiles values('${manager}','PRODUCTION_CONTROL',true),('${viewer}','VIEWER',true),('${member}','SQUAD_MEMBER',true),('${admin}','ADMIN',true);
    grant select on public.profiles to authenticated;
  `)
  await db.exec(readFileSync(join(process.cwd(),'supabase/migrations/20261009120539_part_volume_calculator.sql'),'utf8'))
  await actor(manager)
},30000)
afterAll(async()=>{await db?.close()})
describe('part volume PostgreSQL migration and RLS',()=>{
  it('imports both normalized sources atomically and retrieves 13214 through RPCs',async()=>{
    for(const payload of partVolumeDemo())await db.query('select public.part_volume_import($1::jsonb)',[JSON.stringify(payload)])
    const data=(await db.query<{data:PartVolumeData}>('select public.part_volume_data($1,$2) data',['28270 07BE0',2026])).rows[0].data
    expect(calculatePartAnnualVolume(data,2026).annualPartVolume).toBe(13214)
    expect((await db.query<{n:number}>('select count(*)::int n from public.part_volume_parts')).rows[0].n).toBe(1)
    expect((await db.query<{data:unknown[]}>('select public.part_volume_search($1) data',['2827007BE0'])).rows[0].data).toHaveLength(1)
  })
  it('idempotent retry, previews and years work',async()=>{
    const payload=partVolumeDemo()[0];await db.query('select public.part_volume_import($1::jsonb)',[JSON.stringify({...payload,job:{...payload.job,id:crypto.randomUUID()}})])
    expect((await db.query<{n:number}>('select count(*)::int n from public.part_volume_imports')).rows[0].n).toBe(2)
    const preview=await db.query<{data:{updates:number,inserts:number}}>('select public.part_volume_preview($1::jsonb) data',[JSON.stringify(payload)])
    expect(preview.rows[0].data).toEqual({inserts:0,updates:1})
    expect((await db.query<{data:{years:number[]}}>('select public.part_volume_catalog() data')).rows[0].data.years).toEqual([2026])
  })
  it('negative quantity rolls back job and rows',async()=>{
    const payload=partVolumeDemo()[0];payload.job.id=crypto.randomUUID();payload.job.fileHash='invalid';payload.applications[0].quantityPerVehicle=-1
    await expect(db.query('select public.part_volume_import($1::jsonb)',[JSON.stringify(payload)])).rejects.toThrow()
    expect((await db.query<{n:number}>('select count(*)::int n from public.part_volume_imports')).rows[0].n).toBe(2)
  })
  it('enforces duplicate DETAIL, month validity and FK constraints even outside the frontend',async()=>{
    const duplicate=partVolumeDemo()[1];duplicate.job={...duplicate.job,id:crypto.randomUUID(),fileHash:'duplicate-bp'}
    duplicate.businessPlan.push({...duplicate.businessPlan[0],id:'duplicate'})
    await expect(db.query('select public.part_volume_import($1::jsonb)',[JSON.stringify(duplicate)])).rejects.toThrow(/unique constraint/)
    const invalid=partVolumeDemo()[1];invalid.job={...invalid.job,id:crypto.randomUUID(),fileHash:'invalid-bp'};invalid.businessPlan[0].monthlyVolumes[0]=-1
    await expect(db.query('select public.part_volume_import($1::jsonb)',[JSON.stringify(invalid)])).rejects.toThrow(/check constraint/)
    const orphan=partVolumeDemo()[0];orphan.job={...orphan.job,id:crypto.randomUUID(),fileHash:'orphan'};orphan.applications[0].vehicleConfigurationId='missing'
    await expect(db.query('select public.part_volume_import($1::jsonb)',[JSON.stringify(orphan)])).rejects.toThrow(/foreign key constraint/)
    expect((await db.query<{n:number}>('select count(*)::int n from public.part_volume_imports')).rows[0].n).toBe(2)
  })
  it('viewer reads but cannot insert, update or delete on any feature table',async()=>{
    const rule={id:crypto.randomUUID(),kind:'alias',dimension:'engine',sourceValue:'X',normalizedValue:'Y',targetValue:'Z',active:true,priority:0,notes:'proof'}
    await db.query('insert into public.part_volume_mapping_rules(id,payload) values($1,$2::jsonb)',[rule.id,JSON.stringify(rule)])
    const rows=new Map<string,Record<string,unknown>>()
    for(const table of volumeTables) rows.set(table,(await db.query<Record<string,unknown>>(`select * from public.${table} limit 1`)).rows[0])
    await actor(viewer)
    expect((await db.query<{data:{years:number[]}}>('select public.part_volume_catalog() data')).rows[0].data.years).toEqual([2026])
    for(const table of volumeTables) {
      const cols=table==='part_volume_imports'?['id','kind','year','file_hash','imported_by','payload']:table==='part_volume_applications'?['source_import_id','id','part_id','config_id','payload']:table==='part_volume_mapping_rules'?['id','payload']:table==='business_plan_entries'?['source_import_id','id','year','payload']:['source_import_id','id','payload']
      const row=rows.get(table)!
      expect((await db.query<{n:number}>(`select count(*)::int n from public.${table}`)).rows[0].n).toBeGreaterThan(0)
      await expect(db.query(`insert into public.${table}(${cols.join(',')}) values(${cols.map((_,i)=>`$${i+1}`).join(',')})`,cols.map(c=>typeof row[c]==='object'&&row[c]!==null?JSON.stringify(row[c]):row[c]))).rejects.toThrow(/row-level security/)
      await expect(db.exec(`update public.${table} set payload=payload || '{"test":true}'::jsonb`)).resolves.toBeDefined()
      await expect(db.exec(`delete from public.${table}`)).resolves.toBeDefined()
    }
    await expect(db.query('select public.part_volume_import($1::jsonb)',[JSON.stringify(partVolumeDemo()[0])])).rejects.toThrow('gestores')
    await actor(manager)
    expect((await db.query<{n:number}>('select count(*)::int n from public.part_volume_parts')).rows[0].n).toBe(1)
    for(const table of volumeTables)expect((await db.query<{n:number}>(`select count(*)::int n from public.${table} where payload ? 'test'`)).rows[0].n).toBe(0)
  })
  it('squad roles and inactive profiles cannot read or invoke RPCs',async()=>{
    await actor(member);expect((await db.query<{n:number}>('select count(*)::int n from public.part_volume_parts')).rows[0].n).toBe(0)
    await expect(db.exec('select public.part_volume_catalog()')).rejects.toThrow('autorizado')
    await actor(manager);await db.exec('reset role');await db.query('update profiles set active=false where id=$1',[viewer]);await actor(viewer)
    await expect(db.exec('select public.part_volume_catalog()')).rejects.toThrow('autorizado')
    await actor(manager)
  })
  it('anon has neither table nor RPC grants',async()=>{
    await actor('','anon');await expect(db.exec('select * from public.part_volume_parts')).rejects.toThrow(/permission denied/)
    await expect(db.exec('select public.part_volume_catalog()')).rejects.toThrow(/permission denied/);await actor(manager)
  })
  it('ADMIN can update/delete and republish sources while preserving the same calculation',async()=>{
    await actor(admin)
    for(const table of volumeTables)await db.exec(`update public.${table} set payload=payload || '{"adminCheck":true}'::jsonb`)
    for(const table of ['part_volume_applications','part_volume_parts','part_volume_vehicle_configs','business_plan_entries','part_volume_mapping_rules','part_volume_imports'])await db.exec(`delete from public.${table}`)
    for(const payload of partVolumeDemo())await db.query('select public.part_volume_import($1::jsonb)',[JSON.stringify(payload)])
    const data=(await db.query<{data:PartVolumeData}>('select public.part_volume_data($1,$2) data',['28270 07BE0',2026])).rows[0].data
    expect(calculatePartAnnualVolume(data,2026).annualPartVolume).toBe(13214);expect(data.imports[0].importedBy).toBe(admin)
  })
})

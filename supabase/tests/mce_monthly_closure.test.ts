import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const managerId = '00000000-0000-4000-8000-000000000001'
const ideaId = '00000000-0000-4000-8000-000000000002'
let db: PGlite

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role authenticated; create role anon;
    create schema auth;
    create type public.user_role as enum ('ADMIN','PRODUCTION_CONTROL','SQUAD_LEADER','SQUAD_MEMBER','VIEWER');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.profiles(id uuid primary key,name text not null,email text not null,role public.user_role not null,active boolean not null default true);
    create table public.ideas(id uuid primary key,actual_implementation date,updated_at timestamptz default now());
    create table public.saving_forecasts(id uuid primary key default gen_random_uuid(),idea_id uuid not null references public.ideas(id),reference_month date not null,planned_volume numeric(15,3) not null default 0,saving_per_unit numeric(15,6) not null default 0,forecast_value numeric(15,2) not null default 0,carry_over_value numeric(15,2) not null default 0,source text not null default 'MCE',created_by uuid references public.profiles(id),created_at timestamptz default now(),updated_at timestamptz default now(),unique(idea_id,reference_month));
    create table public.saving_actuals(id uuid primary key default gen_random_uuid(),idea_id uuid not null references public.ideas(id),reference_month date not null,actual_volume numeric(15,3) not null default 0,saving_per_unit numeric(15,6) not null default 0,actual_value numeric(15,2) not null default 0,source text not null default 'MCE',created_by uuid references public.profiles(id),created_at timestamptz default now(),updated_at timestamptz default now(),unique(idea_id,reference_month));
    create function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
    insert into public.profiles values ('${managerId}','Manager','m@example.com','PRODUCTION_CONTROL',true);
    insert into public.profiles values ('00000000-0000-4000-8000-000000000003','Viewer','v@example.com','VIEWER',true);
    insert into public.ideas(id) values ('${ideaId}');
    select set_config('request.jwt.claim.sub','${managerId}',false);
  `)
  const migration = readFileSync(join(process.cwd(),'supabase/migrations/20260925131558_mce_monthly_closure.sql'), 'utf8')
  await db.exec(migration)
}, 30_000)

afterAll(async () => { await db?.close() })

const configuration = {
  ideaId, method:'volume', annualSaving:100, annualVolume:3, epiDate:'2026-02-10', bpYear:2026,
  monthlyVolumes:[3,3,3,3,3,3,3,3,3,3,3,3], monthlyValues:Array(12).fill(0), mismatchReason:'BP sazonal', notes:'',
}

describe('MCE monthly closure migration', () => {
  it('generates 13 forecasts using cutoff 10, six-decimal rate, and informational carry-over', async () => {
    await db.query('select public.mce_configure($1::jsonb)', [JSON.stringify(configuration)])
    const result = await db.query<{ reference_month:string; saving_per_unit:string; forecast_value:string; carry_over_value:string }>(
      'select reference_month::text,saving_per_unit::text,forecast_value::text,carry_over_value::text from public.saving_forecasts order by reference_month')
    expect(result.rows).toHaveLength(13)
    expect(result.rows[0]).toMatchObject({ reference_month:'2026-02-01', saving_per_unit:'33.333333', forecast_value:'100.00', carry_over_value:'0.00' })
    expect(result.rows.at(-1)).toMatchObject({ reference_month:'2027-02-01', forecast_value:'100.00', carry_over_value:'100.00' })
  })

  it('requires explicit entries, closes once, rejects changed retries, and protects OLD and NEW months', async () => {
    const month = '2026-02-01'
    const revision = Number((await db.query<{revision:number}>('select revision from public.mce_month_closures where reference_month=$1',[month])).rows[0].revision)
    await expect(db.query('select public.mce_save_month($1::jsonb)', [JSON.stringify({ month, entries:[], close:true, expectedRevision:revision })])).rejects.toThrow(/resolução explícita/)
    const request = { month, entries:[{ ideaId,volume:2,directValue:null,resolution:'entered',overrideValue:null,reason:'',notes:'' }],close:true,expectedRevision:revision }
    await db.query('select public.mce_save_month($1::jsonb)', [JSON.stringify(request)])
    await expect(db.query('select public.mce_save_month($1::jsonb)', [JSON.stringify(request)])).resolves.toBeDefined()
    await expect(db.query('select public.mce_save_month($1::jsonb)', [JSON.stringify({ ...request, entries:[{ ...request.entries[0],volume:1 }] })])).rejects.toThrow(/fechado/)
    await expect(db.query("update public.saving_actuals set reference_month='2026-03-01' where reference_month='2026-02-01'")).rejects.toThrow(/fechado/)
  })

  it('reopens with reason and permits a new revision', async () => {
    const month = '2026-02-01'
    const revision = Number((await db.query<{revision:number}>('select revision from public.mce_month_closures where reference_month=$1',[month])).rows[0].revision)
    await db.query('select public.mce_reopen_month($1,$2,$3)', [month,'Correção auditada',revision])
    const result = await db.query<{status:string;revision:number}>('select status,revision from public.mce_month_closures where reference_month=$1',[month])
    expect(result.rows[0]).toMatchObject({ status:'draft', revision:revision+1 })
  })

  it('rejects non-manager RPC writes', async () => {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", ['00000000-0000-4000-8000-000000000003'])
    await expect(db.query('select public.mce_configure($1::jsonb)', [JSON.stringify(configuration)])).rejects.toThrow(/gestores financeiros/)
    await db.query("select set_config('request.jwt.claim.sub','',false)")
    await expect(db.query('select public.mce_configure($1::jsonb)', [JSON.stringify(configuration)])).rejects.toThrow(/gestores financeiros/)
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [managerId])
  })

  it('does not silently close legacy forecasts and preserves legacy actuals outside a reconfigured window', async () => {
    await db.query("insert into public.saving_forecasts(idea_id,reference_month,forecast_value,carry_over_value) values($1,'2035-01-01',80,20)",[ideaId])
    await db.query("insert into public.saving_actuals(idea_id,reference_month,actual_value) values($1,'2035-01-01',75)",[ideaId])
    const revision = Number((await db.query<{revision:number}>("select revision from public.mce_month_closures where reference_month='2035-01-01'")).rows[0].revision)
    await expect(db.query('select public.mce_save_month($1::jsonb)',[JSON.stringify({ month:'2035-01-01',entries:[],close:true,expectedRevision:revision })])).rejects.toThrow(/legados sem base/)
    await db.query('select public.mce_configure($1::jsonb)',[JSON.stringify({ ...configuration, annualSaving:120 })])
    expect((await db.query<{actual_value:string}>("select actual_value::text from public.saving_actuals where idea_id=$1 and reference_month='2035-01-01'",[ideaId])).rows[0].actual_value).toBe('75.00')
  })

  it('rejects null enums and rates outside NUMERIC(15,6)', async () => {
    await expect(db.query('select public.mce_configure($1::jsonb)',[JSON.stringify({ ...configuration, method:null })])).rejects.toThrow(/inválida/i)
    await expect(db.query('select public.mce_configure($1::jsonb)',[JSON.stringify({ ...configuration, bpYear:null })])).rejects.toThrow(/inválida/i)
    await expect(db.query('select public.mce_configure($1::jsonb)',[JSON.stringify({ ...configuration, annualSaving:999_999_999_999.99, annualVolume:1, monthlyVolumes:[1,0,0,0,0,0,0,0,0,0,0,0], mismatchReason:'' })])).rejects.toThrow(/saving por carro/)
  })

  it('does not expose load RPC to anon while authenticated users retain access', async () => {
    const result = await db.query<{anon:boolean;authenticated:boolean}>("select has_function_privilege('anon','public.mce_load()','EXECUTE') anon,has_function_privilege('authenticated','public.mce_load()','EXECUTE') authenticated")
    expect(result.rows[0]).toEqual({ anon:false, authenticated:true })
  })

  it('rounds annual saving before the rate and invalidates revisions on direct open imports', async () => {
    await db.query('select public.mce_configure($1::jsonb)',[JSON.stringify({ ...configuration, annualSaving:1.005, annualVolume:1, monthlyVolumes:[1,0,0,0,0,0,0,0,0,0,0,0], mismatchReason:'' })])
    const rate = await db.query<{annual:string;rate:string}>("select c.annual_saving::text annual,f.saving_per_unit::text rate from public.mce_configurations c join public.saving_forecasts f on f.idea_id=c.idea_id where f.reference_month='2026-03-01'",[])
    expect(rate.rows[0]).toEqual({ annual:'1.01', rate:'1.010000' })
    await db.query("insert into public.saving_forecasts(idea_id,reference_month,forecast_value) values($1,'2040-01-01',10)",[ideaId])
    expect((await db.query<{revision:number}>("select revision from public.mce_month_closures where reference_month='2040-01-01'")).rows[0].revision).toBe(1)
    await db.query("update public.saving_forecasts set forecast_value=11 where idea_id=$1 and reference_month='2040-01-01'",[ideaId])
    expect((await db.query<{revision:number}>("select revision from public.mce_month_closures where reference_month='2040-01-01'")).rows[0].revision).toBe(2)
  })

  it('validates month/revision, rejects empty closes, and enforces new-row volume constraints', async () => {
    await expect(db.query('select public.mce_save_month($1::jsonb)',[JSON.stringify({ month:null,entries:[],close:false,expectedRevision:0 })])).rejects.toThrow(/primeiro dia/)
    await expect(db.query('select public.mce_save_month($1::jsonb)',[JSON.stringify({ month:'2039-01-01',entries:[],close:false,expectedRevision:null })])).rejects.toThrow(/revisão esperada/)
    await expect(db.query('select public.mce_save_month($1::jsonb)',[JSON.stringify({ month:'2039-01-01',entries:[],close:true,expectedRevision:0 })])).rejects.toThrow(/ideias elegíveis/)
    await expect(db.query("insert into public.saving_forecasts(idea_id,reference_month,planned_volume) values($1,'2042-01-01',1.5)",[ideaId])).rejects.toThrow(/mce_forecast_volume_valid/)
    await expect(db.query("insert into public.saving_actuals(idea_id,reference_month,actual_volume) values($1,'2042-01-01',-1)",[ideaId])).rejects.toThrow(/mce_actual_volume_valid/)
  })

  it('normalizes explicit zero resolutions and invalidates both months when competence moves', async () => {
    const month='2026-03-01'
    const revision=Number((await db.query<{revision:number}>('select revision from public.mce_month_closures where reference_month=$1',[month])).rows[0].revision)
    await db.query('select public.mce_save_month($1::jsonb)',[JSON.stringify({ month,entries:[{ ideaId,volume:null,directValue:999,resolution:'no_production',overrideValue:null,reason:'Linha parada',notes:'' }],close:false,expectedRevision:revision })])
    const loaded=await db.query<{volume:string;direct_value:string|null}>("select item->>'volume' volume,item->>'directValue' direct_value from jsonb_array_elements(public.mce_load()->'actuals') item where item->>'month'=$1 and item->>'ideaId'=$2",[month,ideaId])
    expect(loaded.rows[0]).toEqual({ volume:'0', direct_value:null })
    await db.query("insert into public.saving_forecasts(idea_id,reference_month,forecast_value) values($1,'2041-01-01',10)",[ideaId])
    const oldBefore=Number((await db.query<{revision:number}>("select revision from public.mce_month_closures where reference_month='2041-01-01'")).rows[0].revision)
    await db.query("update public.saving_forecasts set reference_month='2041-02-01' where idea_id=$1 and reference_month='2041-01-01'",[ideaId])
    expect(Number((await db.query<{revision:number}>("select revision from public.mce_month_closures where reference_month='2041-01-01'")).rows[0].revision)).toBe(oldBefore+1)
    expect(Number((await db.query<{revision:number}>("select revision from public.mce_month_closures where reference_month='2041-02-01'")).rows[0].revision)).toBe(1)
  })
})

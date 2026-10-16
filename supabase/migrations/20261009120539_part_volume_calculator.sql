-- Versioned normalized datasets. Calculations remain on demand in TypeScript.
create table public.part_volume_imports (
  id uuid primary key,
  kind text not null check (kind in ('ppl','bp')),
  year integer check (year between 1900 and 2200),
  file_hash text not null unique,
  imported_by uuid not null references public.profiles(id),
  imported_at timestamptz not null default now(),
  payload jsonb not null,
  check ((kind='ppl' and year is null) or (kind='bp' and year is not null)),
  check (jsonb_typeof(payload->'warnings')='array' and payload->>'status'='completed')
);
create index part_volume_imports_latest_idx on public.part_volume_imports(kind, year, imported_at desc, id);
create index part_volume_imports_actor_idx on public.part_volume_imports(imported_by);

create table public.part_volume_parts (
  source_import_id uuid not null references public.part_volume_imports(id),
  id text not null,
  payload jsonb not null,
  part_number text generated always as (payload->>'partNumber') stored not null,
  search_key text generated always as (payload->>'searchKey') stored not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (source_import_id,id),
  unique (source_import_id,part_number),
  check (length(part_number)>0 and length(search_key)>0),
  check ((payload->>'id'=id and payload->>'sourceImportId'=source_import_id::text) is true)
);
create index part_volume_parts_search_idx on public.part_volume_parts(source_import_id,search_key);

create table public.part_volume_vehicle_configs (
  source_import_id uuid not null references public.part_volume_imports(id),
  id text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (source_import_id,id),
  check (payload ?& array['model','market','body','engine','transmission']),
  check ((payload->>'id'=id and payload->>'sourceImportId'=source_import_id::text) is true)
);
create table public.part_volume_applications (
  source_import_id uuid not null references public.part_volume_imports(id),
  id text not null,
  part_id text not null,
  config_id text not null,
  payload jsonb not null,
  quantity_per_vehicle numeric generated always as ((payload->>'quantityPerVehicle')::numeric) stored not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (source_import_id,id),
  unique (source_import_id,part_id,config_id),
  foreign key (source_import_id,part_id) references public.part_volume_parts(source_import_id,id),
  foreign key (source_import_id,config_id) references public.part_volume_vehicle_configs(source_import_id,id),
  check (quantity_per_vehicle>0 and quantity_per_vehicle<1000000000),
  check ((payload->>'id'=id and payload->>'sourceImportId'=source_import_id::text and payload->>'partId'=part_id and payload->>'vehicleConfigurationId'=config_id) is true)
);
create index part_volume_applications_config_idx on public.part_volume_applications(source_import_id,config_id);

create function public.part_volume_valid_bp(value jsonb) returns boolean
language sql immutable security invoker set search_path = '' as $$
  select jsonb_typeof(value->'monthlyVolumes')='array'
    and jsonb_array_length(value->'monthlyVolumes')=12
    and not exists(select 1 from jsonb_array_elements(value->'monthlyVolumes') m where m <> 'null'::jsonb and (jsonb_typeof(m)<>'number' or m::numeric<0))
    and (value->'annualVolume'='null'::jsonb or (jsonb_typeof(value->'annualVolume')='number' and (value->>'annualVolume')::numeric>=0))
    and ((value->>'rowKind')<>'DETAIL' or value->'annualVolume'<>'null'::jsonb or not exists(select 1 from jsonb_array_elements(value->'monthlyVolumes') m where m='null'::jsonb));
$$;
create function public.part_volume_bp_key(value jsonb) returns text language sql immutable security invoker set search_path='' as $$
  select jsonb_object_agg(key,to_jsonb(upper(regexp_replace(trim(translate(val #>> '{}','ÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇáàãâäéèêëíìîïóòõôöúùûüç','AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc')),'\s+',' ','g'))))::text
  from jsonb_each(value) item(key,val) where key in ('model','market','body','engine','transmission') or
    (key in ('trim','specGroup','nation','bt','ec','et','ft','ta','ocn','version','grade','extColor','intColor') and upper(trim(val #>> '{}')) not in ('','ANY','UNKNOWN','EMPTY'));
$$;
create table public.business_plan_entries (
  source_import_id uuid not null references public.part_volume_imports(id),
  id text not null,
  year integer not null check(year between 1900 and 2200),
  payload jsonb not null,
  model text generated always as (payload->>'model') stored not null,
  market text generated always as (payload->>'market') stored not null,
  body text generated always as (payload->>'body') stored not null,
  engine text generated always as (payload->>'engine') stored not null,
  transmission text generated always as (payload->>'transmission') stored not null,
  row_kind text generated always as (payload->>'rowKind') stored not null check(row_kind in ('DETAIL','SUBTOTAL','TOTAL','GRAND_TOTAL')),
  match_key text generated always as (public.part_volume_bp_key(payload)) stored not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (source_import_id,id),
  check(public.part_volume_valid_bp(payload) is true),
  check ((payload->>'id'=id and payload->>'sourceImportId'=source_import_id::text and (payload->>'year')::integer=year) is true)
);
create unique index business_plan_entries_detail_unique on public.business_plan_entries(source_import_id,match_key) where row_kind='DETAIL';
create index business_plan_entries_dimensions_idx on public.business_plan_entries(year,model,market,body,engine,transmission);

create table public.part_volume_mapping_rules (
  id uuid primary key,
  payload jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((payload->>'dimension' in ('model','market','body','engine','transmission','trim','specGroup','nation','bt','ec','et','ft','ta','ocn','version','grade','extColor','intColor')) is true),
  check ((payload->>'kind' in ('alias','share')) is true),
  check ((length(trim(payload->>'sourceValue'))>0 and length(trim(payload->>'notes'))>0) is true),
  check ((jsonb_typeof(payload->'active')='boolean' and jsonb_typeof(payload->'priority')='number') is true),
  check (((payload->>'kind'='alias' and length(trim(payload->>'normalizedValue'))>0) or
    (payload->>'kind'='share' and jsonb_typeof(payload->'share')='number' and (payload->>'share')::numeric between 0 and 1)) is true),
  check ((payload->>'id'=id::text) is true)
);

create function public.part_volume_stamp_row() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  new.updated_at:=now();
  if tg_table_name in ('business_plan_entries','part_volume_mapping_rules') then new.payload:=new.payload || jsonb_build_object('updatedAt',now());end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['part_volume_parts','part_volume_vehicle_configs','part_volume_applications','business_plan_entries','part_volume_mapping_rules'] loop
    execute format('create trigger volume_stamp before insert or update on public.%I for each row execute function public.part_volume_stamp_row()',t);
  end loop;
end $$;
revoke all on function public.part_volume_stamp_row() from public,anon;

-- Check active database profiles, never client metadata. No SECURITY DEFINER RPCs.
create function public.part_volume_allowed(manage boolean default false) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active
    and (p.role::text in ('ADMIN','PRODUCTION_CONTROL') or (not manage and p.role::text='VIEWER')));
$$;
do $$ declare t text; begin
  foreach t in array array['part_volume_imports','part_volume_parts','part_volume_vehicle_configs','part_volume_applications','business_plan_entries','part_volume_mapping_rules'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon',t);
    execute format('grant select, insert, update, delete on public.%I to authenticated',t);
    execute format('create policy volume_read on public.%I for select to authenticated using ((select public.part_volume_allowed(false)))',t);
    execute format('create policy volume_insert on public.%I for insert to authenticated with check ((select public.part_volume_allowed(true)))',t);
    execute format('create policy volume_update on public.%I for update to authenticated using ((select public.part_volume_allowed(true))) with check ((select public.part_volume_allowed(true)))',t);
    execute format('create policy volume_delete on public.%I for delete to authenticated using ((select public.part_volume_allowed(true)))',t);
  end loop;
end $$;

create function public.part_volume_catalog() returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.part_volume_allowed(false) then raise exception 'Acesso não autorizado ao Part Volume Calculator.'; end if;
  return jsonb_build_object('years',coalesce((select jsonb_agg(year order by year desc) from (select distinct year from public.part_volume_imports where kind='bp') y),'[]'::jsonb),
    'rules',coalesce((select jsonb_agg(payload) from public.part_volume_mapping_rules),'[]'::jsonb),
    'imports',coalesce((select jsonb_agg(payload order by imported_at desc,id desc) from public.part_volume_imports),'[]'::jsonb));
end $$;
create function public.part_volume_search(query text) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare ppl uuid; key text; begin
  if not public.part_volume_allowed(false) then raise exception 'Acesso não autorizado.'; end if;
  select id into ppl from public.part_volume_imports where kind='ppl' order by imported_at desc,id desc limit 1;
  key:=upper(regexp_replace(trim(query),'\s','','g'));
  if exists(select 1 from public.part_volume_parts where source_import_id=ppl and search_key=key) then
    return (select jsonb_agg(payload order by (part_number=query) desc,part_number) from public.part_volume_parts where source_import_id=ppl and search_key=key);
  end if;
  return coalesce((select jsonb_agg(payload) from (
    select payload from public.part_volume_parts where source_import_id=ppl and length(key)>0
      and (position(key in search_key)>0 or position(upper(trim(query)) in upper(payload->>'partName'))>0)
    order by (part_number=query) desc,(search_key=key) desc,part_number limit 20) p),'[]'::jsonb);
end $$;
create function public.part_volume_data(part_id text,bp_year integer) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare ppl uuid; bp uuid; part jsonb; begin
  if not public.part_volume_allowed(false) then raise exception 'Acesso não autorizado.'; end if;
  select id into ppl from public.part_volume_imports where kind='ppl' order by imported_at desc,id desc limit 1;
  select id into bp from public.part_volume_imports where kind='bp' and year=bp_year order by imported_at desc,id desc limit 1;
  select payload into part from public.part_volume_parts where source_import_id=ppl and id=part_id;
  if part is null then raise exception 'Part Number não encontrado na PPL atual.'; end if;
  return jsonb_build_object('part',part,
    'configurations',coalesce((select jsonb_agg(payload) from public.part_volume_vehicle_configs where source_import_id=ppl),'[]'::jsonb),
    'applications',coalesce((select jsonb_agg(payload) from public.part_volume_applications where source_import_id=ppl and part_volume_applications.part_id=part_volume_data.part_id),'[]'::jsonb),
    'businessPlan',coalesce((select jsonb_agg(payload) from public.business_plan_entries where source_import_id=bp),'[]'::jsonb),
    'imports',coalesce((select jsonb_agg(payload) from public.part_volume_imports where id=ppl or id=bp),'[]'::jsonb),
    'rules',coalesce((select jsonb_agg(payload) from public.part_volume_mapping_rules),'[]'::jsonb));
end $$;
create function public.part_volume_import(payload jsonb) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare job jsonb; new_id uuid; existing jsonb; entry jsonb; begin
  if not public.part_volume_allowed(true) then raise exception 'Somente gestores podem importar PPL/BP.'; end if;
  new_id:=(payload->'job'->>'id')::uuid;
  if not (payload ?& array['job','parts','configurations','applications','businessPlan']) or
    jsonb_typeof(payload->'parts')<>'array' or jsonb_typeof(payload->'configurations')<>'array' or
    jsonb_typeof(payload->'applications')<>'array' or jsonb_typeof(payload->'businessPlan')<>'array' then raise exception 'Payload incompleto.';end if;
  job:=(payload->'job') || jsonb_build_object('importedBy',auth.uid(),'importedAt',now(),'status','completed');
  job:=job || jsonb_build_object('rowCount',case when job->>'kind'='ppl' then jsonb_array_length(payload->'parts') else jsonb_array_length(payload->'businessPlan') end,
    'configurationCount',jsonb_array_length(payload->'configurations'),'applicationCount',jsonb_array_length(payload->'applications'));
  if (job->>'kind'='ppl' and (jsonb_array_length(payload->'businessPlan')>0 or jsonb_array_length(payload->'parts')=0)) or
    (job->>'kind'='bp' and (jsonb_array_length(payload->'parts')>0 or jsonb_array_length(payload->'configurations')>0 or jsonb_array_length(payload->'applications')>0 or not exists(select 1 from jsonb_array_elements(payload->'businessPlan') e where e->>'rowKind'='DETAIL'))) then
    raise exception 'Payload incompatível com o tipo de importação.';
  end if;
  insert into public.part_volume_imports(id,kind,year,file_hash,imported_by,payload)
    values(new_id,job->>'kind',(job->>'year')::integer,job->>'fileHash',auth.uid(),job) on conflict(file_hash) do nothing returning part_volume_imports.payload into existing;
  if existing is null then select i.payload into existing from public.part_volume_imports i where i.file_hash=job->>'fileHash';return existing;end if;
  for entry in select value from jsonb_array_elements(payload->'parts') loop
    insert into public.part_volume_parts(source_import_id,id,payload) values(new_id,entry->>'id',entry || jsonb_build_object('sourceImportId',new_id));
  end loop;
  for entry in select value from jsonb_array_elements(payload->'configurations') loop
    insert into public.part_volume_vehicle_configs(source_import_id,id,payload) values(new_id,entry->>'id',entry || jsonb_build_object('sourceImportId',new_id));
  end loop;
  for entry in select value from jsonb_array_elements(payload->'applications') loop
    insert into public.part_volume_applications(source_import_id,id,part_id,config_id,payload) values(new_id,entry->>'id',entry->>'partId',entry->>'vehicleConfigurationId',entry || jsonb_build_object('sourceImportId',new_id));
  end loop;
  for entry in select value from jsonb_array_elements(payload->'businessPlan') loop
    if (entry->>'year')::integer<>(job->>'year')::integer then raise exception 'Ano BP inconsistente.';end if;
    insert into public.business_plan_entries(source_import_id,id,year,payload) values(new_id,entry->>'id',(entry->>'year')::integer,entry || jsonb_build_object('sourceImportId',new_id));
  end loop;
  return job;
end $$;

create function public.part_volume_preview(payload jsonb) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare latest uuid; updates integer; total integer; begin
  if not public.part_volume_allowed(true) then raise exception 'Somente gestores podem importar.';end if;
  select id into latest from public.part_volume_imports where kind=part_volume_preview.payload->'job'->>'kind' and (kind='ppl' or year=(part_volume_preview.payload->'job'->>'year')::integer) order by imported_at desc,id desc limit 1;
  if payload->'job'->>'kind'='ppl' then
    total:=jsonb_array_length(payload->'parts');
    select count(*) into updates from jsonb_array_elements(payload->'parts') e where exists(select 1 from public.part_volume_parts p where p.source_import_id=latest and p.id=e->>'id');
  else
    total:=jsonb_array_length(payload->'businessPlan');
    select count(*) into updates from jsonb_array_elements(payload->'businessPlan') e where exists(select 1 from public.business_plan_entries p where p.source_import_id=latest and p.match_key=public.part_volume_bp_key(e) and p.row_kind=e->>'rowKind');
  end if;
  return jsonb_build_object('inserts',total-updates,'updates',updates);
end $$;
revoke all on function public.part_volume_valid_bp(jsonb),public.part_volume_bp_key(jsonb),public.part_volume_allowed(boolean),public.part_volume_catalog(),public.part_volume_search(text),public.part_volume_data(text,integer),public.part_volume_import(jsonb),public.part_volume_preview(jsonb) from public,anon;
grant execute on function public.part_volume_valid_bp(jsonb),public.part_volume_bp_key(jsonb),public.part_volume_allowed(boolean),public.part_volume_catalog(),public.part_volume_search(text),public.part_volume_data(text,integer),public.part_volume_import(jsonb),public.part_volume_preview(jsonb) to authenticated;

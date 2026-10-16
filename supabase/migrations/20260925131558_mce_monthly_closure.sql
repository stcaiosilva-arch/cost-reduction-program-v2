create schema if not exists private;

alter table public.saving_forecasts
  add column if not exists mce_method text check (mce_method is null or mce_method in ('volume','direct')),
  add column if not exists calculation_basis jsonb;

alter table public.saving_actuals
  add column if not exists mce_resolution text check (mce_resolution is null or mce_resolution in ('entered','no_production','not_applicable')),
  add column if not exists direct_value numeric(15,2),
  add column if not exists override_value numeric(15,2),
  add column if not exists reason text not null default '',
  add column if not exists notes text not null default '',
  add column if not exists calculation_basis jsonb;

alter table public.saving_forecasts
  add constraint mce_forecast_volume_valid check (planned_volume>=0 and planned_volume=trunc(planned_volume) and planned_volume<=1000000000) not valid,
  add constraint mce_forecast_managed_basis check (mce_method is null or calculation_basis is not null) not valid;

alter table public.saving_actuals
  add constraint mce_actual_volume_valid check (actual_volume>=0 and actual_volume=trunc(actual_volume) and actual_volume<=1000000000) not valid,
  add constraint mce_actual_managed_basis check (mce_resolution is null or calculation_basis is not null) not valid,
  add constraint mce_actual_resolution_coherent check (
    mce_resolution is null
    or (mce_resolution='entered')
    or (mce_resolution in ('no_production','not_applicable') and actual_volume=0 and actual_value=0 and direct_value is null and override_value is null and btrim(reason)<>'')
  ) not valid,
  add constraint mce_actual_override_reason check (override_value is null or (mce_resolution='entered' and btrim(reason)<>'')) not valid;

alter table public.ideas
  add column if not exists mce_method text check (mce_method is null or mce_method in ('volume','direct')),
  add column if not exists mce_annual_saving numeric(15,2),
  add column if not exists mce_bp_annual_volume numeric(15,3);

create table public.mce_configurations (
  idea_id uuid primary key references public.ideas(id) on delete cascade,
  method text not null check (method in ('volume','direct')),
  annual_saving numeric(15,2) not null,
  annual_volume numeric(15,3),
  epi_date date not null,
  bp_year integer not null check (bp_year between 1900 and 2200),
  monthly_volumes numeric(15,3)[] not null,
  monthly_values numeric(15,2)[] not null,
  mismatch_reason text not null default '',
  notes text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mce_configuration_months check (cardinality(monthly_volumes)=12 and cardinality(monthly_values)=12),
  constraint mce_configuration_volume check (
    (method='volume' and annual_volume > 0 and annual_volume=trunc(annual_volume))
    or (method='direct' and annual_volume is null)
  )
);

create table public.mce_month_closures (
  reference_month date primary key check (extract(day from reference_month)=1),
  status text not null default 'draft' check (status in ('draft','closed')),
  revision integer not null default 0 check (revision >= 0),
  closed_at timestamptz,
  closed_by uuid references public.profiles(id) on delete set null,
  last_close_request jsonb,
  updated_at timestamptz not null default now(),
  constraint mce_closure_metadata check (
    (status='draft' and closed_at is null and closed_by is null)
    or (status='closed' and closed_at is not null and closed_by is not null)
  )
);

create table public.mce_events (
  id bigint generated always as identity primary key,
  reference_month date check (reference_month is null or extract(day from reference_month)=1),
  idea_id uuid references public.ideas(id) on delete set null,
  action text not null,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  actor_name text not null,
  reason text not null default '',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists mce_configurations_bp_year_idx on public.mce_configurations(bp_year);
create index if not exists mce_closures_status_month_idx on public.mce_month_closures(status, reference_month);
create index if not exists mce_events_month_created_idx on public.mce_events(reference_month, created_at desc);
create index if not exists mce_events_idea_created_idx on public.mce_events(idea_id, created_at desc);

create trigger set_mce_configurations_updated_at before update on public.mce_configurations
for each row execute function public.set_updated_at();

alter table public.mce_configurations enable row level security;
alter table public.mce_month_closures enable row level security;
alter table public.mce_events enable row level security;

create policy "authenticated read mce configurations" on public.mce_configurations
for select to authenticated using (true);
create policy "authenticated read mce closures" on public.mce_month_closures
for select to authenticated using (true);
create policy "authenticated read mce events" on public.mce_events
for select to authenticated using (true);

create or replace function private.mce_assert_manager()
returns public.profiles
language plpgsql
security definer
set search_path=''
as $$
declare actor public.profiles;
begin
  select p.* into actor from public.profiles p
  where p.id=(select auth.uid()) and p.active and p.role in ('ADMIN','PRODUCTION_CONTROL');
  if actor.id is null then raise exception 'Somente gestores financeiros podem alterar o fechamento MCE.' using errcode='42501'; end if;
  return actor;
end;
$$;

create or replace function private.mce_guard_closed_month()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare target_month date;
begin
  perform pg_advisory_xact_lock(hashtext('mce-monthly-close'));
  target_month := case when tg_op='DELETE' then old.reference_month else new.reference_month end;
  if exists(select 1 from public.mce_month_closures c where c.reference_month=target_month and c.status='closed') then
    raise exception 'O mês % está fechado e precisa ser reaberto antes de qualquer alteração.', target_month using errcode='55000';
  end if;
  if tg_op='UPDATE' and old.reference_month<>new.reference_month
    and exists(select 1 from public.mce_month_closures c where c.reference_month=old.reference_month and c.status='closed') then
    raise exception 'O mês % está fechado e precisa ser reaberto antes de qualquer alteração.', old.reference_month using errcode='55000';
  end if;
  return case when tg_op='DELETE' then old else new end;
end;
$$;

create trigger guard_closed_forecast before insert or update or delete on public.saving_forecasts
for each row execute function private.mce_guard_closed_month();
create trigger guard_closed_actual before insert or update or delete on public.saving_actuals
for each row execute function private.mce_guard_closed_month();

create or replace function private.mce_audit_saving_change()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare actor public.profiles; row_data jsonb; target_month date; target_idea uuid;
begin
  row_data := case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  target_month := (row_data->>'reference_month')::date; target_idea := (row_data->>'idea_id')::uuid;
  insert into public.mce_month_closures(reference_month,status,revision)
  values(target_month,'draft',1)
  on conflict(reference_month) do update set revision=public.mce_month_closures.revision+1,updated_at=now()
  where public.mce_month_closures.status='draft';
  if tg_op='UPDATE' and old.reference_month<>new.reference_month then
    insert into public.mce_month_closures(reference_month,status,revision)
    values(old.reference_month,'draft',1)
    on conflict(reference_month) do update set revision=public.mce_month_closures.revision+1,updated_at=now()
    where public.mce_month_closures.status='draft';
  end if;
  select p.* into actor from public.profiles p where p.id=(select auth.uid());
  if actor.id is null then return case when tg_op='DELETE' then old else new end; end if;
  insert into public.mce_events(reference_month,idea_id,action,actor_id,actor_name,payload)
  values(target_month,target_idea,lower(tg_table_name||'_'||tg_op),actor.id,actor.name,
    jsonb_build_object('before',case when tg_op='INSERT' then null else to_jsonb(old) end,'after',case when tg_op='DELETE' then null else to_jsonb(new) end));
  return case when tg_op='DELETE' then old else new end;
end;
$$;
create trigger audit_mce_forecast after insert or update or delete on public.saving_forecasts
for each row execute function private.mce_audit_saving_change();
create trigger audit_mce_actual after insert or update or delete on public.saving_actuals
for each row execute function private.mce_audit_saving_change();

create or replace function private.mce_events_immutable()
returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Eventos MCE são imutáveis.' using errcode='55000'; end;
$$;
create trigger mce_events_immutable before update or delete on public.mce_events
for each row execute function private.mce_events_immutable();

create or replace function public.mce_load()
returns jsonb
language sql
stable
security invoker
set search_path=''
as $$
select jsonb_build_object(
  'configurations', coalesce((select jsonb_agg(jsonb_build_object(
    'ideaId',c.idea_id,'method',c.method,'annualSaving',c.annual_saving,'annualVolume',c.annual_volume,
    'epiDate',c.epi_date,'bpYear',c.bp_year,'monthlyVolumes',c.monthly_volumes,'monthlyValues',c.monthly_values,
    'mismatchReason',c.mismatch_reason,'notes',c.notes) order by c.idea_id) from public.mce_configurations c),'[]'::jsonb),
  'forecasts', coalesce((select jsonb_agg(jsonb_build_object(
    'ideaId',f.idea_id,'month',f.reference_month,'plannedVolume',f.planned_volume,'savingPerUnit',f.saving_per_unit,
    'planned',case when f.mce_method is null then f.forecast_value+f.carry_over_value else f.forecast_value end,'carryOver',f.carry_over_value,'method',coalesce(f.mce_method,'direct'),
    'basis',f.calculation_basis) order by f.reference_month,f.idea_id) from public.saving_forecasts f),'[]'::jsonb),
  'actuals', coalesce((select jsonb_agg(jsonb_build_object(
    'ideaId',a.idea_id,'month',a.reference_month,'volume',case when a.mce_resolution='entered' then a.actual_volume when a.mce_resolution in ('no_production','not_applicable') then 0 end,
    'directValue',case when a.mce_resolution is null then coalesce(a.direct_value,a.actual_value) else a.direct_value end,'resolution',coalesce(a.mce_resolution,'entered'),'overrideValue',a.override_value,'reason',a.reason,'notes',a.notes,
    'savingPerUnit',a.saving_per_unit,'actual',a.actual_value) order by a.reference_month,a.idea_id)
    from public.saving_actuals a),'[]'::jsonb),
  'closures', coalesce((select jsonb_agg(jsonb_build_object(
    'month',c.reference_month,'status',c.status,'revision',c.revision,'closedAt',c.closed_at,
    'closedBy',p.name,'updatedAt',c.updated_at) order by c.reference_month) from public.mce_month_closures c left join public.profiles p on p.id=c.closed_by),'[]'::jsonb),
  'events', coalesce((select jsonb_agg(jsonb_build_object(
    'id',e.id::text,'month',e.reference_month,'ideaId',e.idea_id,'action',e.action,'actor',e.actor_name,
    'at',e.created_at,'reason',e.reason,'payload',e.payload) order by e.created_at desc) from public.mce_events e),'[]'::jsonb)
);
$$;

create or replace function public.mce_configure(configuration jsonb)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare
  actor public.profiles; idea uuid; method text; annual numeric; annual_volume numeric; epi date; bp integer;
  volumes numeric[]; values_by_month numeric[]; start_month date; target_month date; slot integer;
  planned_volume numeric; unit_value numeric; planned_value numeric; basis jsonb; offset_no integer;
begin
  perform pg_advisory_xact_lock(hashtext('mce-monthly-close'));
  actor := private.mce_assert_manager();
  idea := (configuration->>'ideaId')::uuid; method := configuration->>'method';
  annual := round((configuration->>'annualSaving')::numeric,2); annual_volume := nullif(configuration->>'annualVolume','')::numeric;
  epi := (configuration->>'epiDate')::date; bp := (configuration->>'bpYear')::integer;
  select coalesce(array_agg(value::numeric order by ord),'{}') into volumes from jsonb_array_elements_text(configuration->'monthlyVolumes') with ordinality x(value,ord);
  select coalesce(array_agg(round(value::numeric,2) order by ord),'{}') into values_by_month from jsonb_array_elements_text(configuration->'monthlyValues') with ordinality x(value,ord);
  if not exists(select 1 from public.ideas i where i.id=idea) then raise exception 'Ideia inexistente.' using errcode='23503'; end if;
  if method is null or method not in ('volume','direct') or annual is null or abs(annual)>999999999999.99 or epi is null or bp is null or cardinality(volumes)<>12 or cardinality(values_by_month)<>12 then raise exception 'Configuração MCE inválida.' using errcode='22023'; end if;
  if exists(select 1 from unnest(volumes) v where v is null or v<0 or v<>trunc(v) or v>1000000000) then raise exception 'Volumes mensais devem ser inteiros e não negativos.' using errcode='22023'; end if;
  if method='volume' and (annual_volume is null or annual_volume<=0 or annual_volume<>trunc(annual_volume) or annual_volume>1000000000) then raise exception 'O volume anual deve ser inteiro e maior que zero.' using errcode='22023'; end if;
  if method='volume' and abs(round(annual/annual_volume,6))>999999999.999999 then raise exception 'O saving por carro ultrapassa o limite suportado.' using errcode='22003'; end if;
  if method='volume' and (select coalesce(sum(v),0) from unnest(volumes) v)<>annual_volume and btrim(coalesce(configuration->>'mismatchReason',''))='' then raise exception 'A soma dos volumes BP difere do volume anual. Corrija ou justifique.' using errcode='23514'; end if;
  if method='direct' and exists(select 1 from unnest(values_by_month) v where v is null or abs(v)>999999999999.99) then raise exception 'Valores mensais diretos inválidos.' using errcode='22023'; end if;
  if method='direct' then annual_volume := null; end if;
  if bp not between 1900 and 2200 then raise exception 'Ano BP inválido.' using errcode='22023'; end if;
  start_month := date_trunc('month',epi)::date + case when extract(day from epi)>10 then interval '1 month' else interval '0 month' end;
  basis := jsonb_build_object('ideaId',idea,'method',method,'annualSaving',annual,'annualVolume',annual_volume,'epiDate',epi,
    'bpYear',bp,'monthlyVolumes',to_jsonb(volumes),'monthlyValues',to_jsonb(values_by_month),
    'mismatchReason',coalesce(configuration->>'mismatchReason',''),'notes',coalesce(configuration->>'notes',''));
  insert into public.mce_configurations(idea_id,method,annual_saving,annual_volume,epi_date,bp_year,monthly_volumes,monthly_values,mismatch_reason,notes,updated_by)
  values(idea,method,annual,annual_volume,epi,bp,volumes,values_by_month,coalesce(configuration->>'mismatchReason',''),coalesce(configuration->>'notes',''),actor.id)
  on conflict(idea_id) do update set method=excluded.method,annual_saving=excluded.annual_saving,annual_volume=excluded.annual_volume,
    epi_date=excluded.epi_date,bp_year=excluded.bp_year,monthly_volumes=excluded.monthly_volumes,monthly_values=excluded.monthly_values,
    mismatch_reason=excluded.mismatch_reason,notes=excluded.notes,updated_by=excluded.updated_by;
  update public.ideas set actual_implementation=epi,mce_method=method,mce_annual_saving=annual,mce_bp_annual_volume=annual_volume where id=idea;
  insert into public.mce_month_closures(reference_month,status,revision)
  select (start_month+make_interval(months=>n))::date,'draft',0 from generate_series(0,12) n
  on conflict(reference_month) do nothing;
  update public.mce_month_closures c set revision=c.revision+1,updated_at=now()
  where c.status='draft' and (
    exists(select 1 from public.saving_forecasts f where f.idea_id=idea and f.reference_month=c.reference_month and f.mce_method is not null)
    or exists(select 1 from generate_series(0,12) n where c.reference_month=(start_month+make_interval(months=>n))::date)
  );
  delete from public.saving_actuals a where a.idea_id=idea
    and not exists(select 1 from public.mce_month_closures c where c.reference_month=a.reference_month and c.status='closed')
    and (
      exists(select 1 from public.saving_forecasts f where f.idea_id=idea and f.reference_month=a.reference_month and f.mce_method is not null)
      or exists(select 1 from generate_series(0,12) n where a.reference_month=(start_month+make_interval(months=>n))::date)
    );
  delete from public.saving_forecasts f where f.idea_id=idea and f.mce_method is not null
    and not exists(select 1 from public.mce_month_closures c where c.reference_month=f.reference_month and c.status='closed');
  for offset_no in 0..12 loop
    target_month := (start_month + make_interval(months=>offset_no))::date;
    if not exists(select 1 from public.mce_month_closures c where c.reference_month=target_month and c.status='closed') then
      slot := extract(month from target_month)::integer;
      planned_volume := case when method='volume' then volumes[slot] else 0 end;
      unit_value := case when method='volume' then round(annual/annual_volume,6) else 0 end;
      planned_value := round(case when method='volume' then planned_volume*unit_value else values_by_month[slot] end,2);
      insert into public.saving_forecasts(idea_id,reference_month,planned_volume,saving_per_unit,forecast_value,carry_over_value,source,created_by,mce_method,calculation_basis)
      values(idea,target_month,planned_volume,unit_value,
        planned_value,
        case when extract(year from target_month)::integer>extract(year from start_month)::integer then planned_value else 0 end,
        'MCE',actor.id,method,basis)
      on conflict(idea_id,reference_month) do update set planned_volume=excluded.planned_volume,saving_per_unit=excluded.saving_per_unit,
        forecast_value=excluded.forecast_value,carry_over_value=excluded.carry_over_value,source=excluded.source,created_by=excluded.created_by,
        mce_method=excluded.mce_method,calculation_basis=excluded.calculation_basis;
    end if;
  end loop;
  insert into public.mce_events(idea_id,action,actor_id,actor_name,payload) values(idea,'configuration_saved',actor.id,actor.name,basis);
end;
$$;

create or replace function public.mce_save_month(request jsonb)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare
  actor public.profiles; target_month date; expected integer; do_close boolean; current_row public.mce_month_closures;
  entry jsonb; forecast public.saving_forecasts; resolution text; volume numeric; direct_value numeric; override_value numeric;
  calculated numeric; reason text; item_count integer; before_rows jsonb; after_rows jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('mce-monthly-close'));
  actor := private.mce_assert_manager(); target_month := (request->>'month')::date;
  if target_month is null or extract(day from target_month)<>1 then raise exception 'O mês deve usar o primeiro dia.' using errcode='22023'; end if;
  expected := (request->>'expectedRevision')::integer; do_close := coalesce((request->>'close')::boolean,false);
  if expected is null or expected<0 then raise exception 'A revisão esperada deve ser um inteiro não negativo.' using errcode='22023'; end if;
  select * into current_row from public.mce_month_closures where reference_month=target_month for update;
  if current_row.status='closed' then
    if do_close and current_row.revision=expected+1 and current_row.last_close_request=request then return; end if;
    raise exception 'O mês está fechado.' using errcode='55000';
  end if;
  if coalesce(current_row.revision,0)<>expected then raise exception 'Conflito de revisão. Recarregue o mês.' using errcode='40001'; end if;
  if exists(select 1 from public.saving_forecasts f where f.reference_month=target_month and f.mce_method is null) then
    raise exception 'Existem forecasts legados sem base de cálculo. Configure as ideias antes de salvar ou fechar o mês.' using errcode='23514';
  end if;
  if do_close and not exists(select 1 from public.saving_forecasts f where f.reference_month=target_month and f.mce_method is not null) then
    raise exception 'Não há ideias elegíveis para fechar neste mês.' using errcode='23514';
  end if;
  select count(*) into item_count from jsonb_array_elements(coalesce(request->'entries','[]'));
  if item_count<>(select count(distinct value->>'ideaId') from jsonb_array_elements(coalesce(request->'entries','[]'))) then raise exception 'Há entradas duplicadas.' using errcode='22023'; end if;
  if do_close and exists(select 1 from public.saving_forecasts f where f.reference_month=target_month and f.mce_method is not null
    and not exists(select 1 from jsonb_array_elements(coalesce(request->'entries','[]')) e where (e.value->>'ideaId')::uuid=f.idea_id))
    then raise exception 'Todas as ideias elegíveis precisam de resolução explícita.' using errcode='23514'; end if;
  select coalesce(jsonb_agg(to_jsonb(a) order by a.idea_id),'[]'::jsonb) into before_rows from public.saving_actuals a where a.reference_month=target_month;
  delete from public.saving_actuals a where a.reference_month=target_month and exists(
    select 1 from public.saving_forecasts f where f.idea_id=a.idea_id and f.reference_month=a.reference_month and f.mce_method is not null
  );
  for entry in select value from jsonb_array_elements(coalesce(request->'entries','[]')) loop
    select * into forecast from public.saving_forecasts f where f.idea_id=(entry->>'ideaId')::uuid and f.reference_month=target_month and f.mce_method is not null;
    if forecast.id is null then raise exception 'Entrada sem forecast elegível.' using errcode='23503'; end if;
    resolution := entry->>'resolution'; reason := btrim(coalesce(entry->>'reason',''));
    volume := nullif(entry->>'volume','')::numeric; direct_value := nullif(entry->>'directValue','')::numeric; override_value := nullif(entry->>'overrideValue','')::numeric;
    if resolution is null or resolution not in ('entered','no_production','not_applicable') then raise exception 'Resolução inválida.' using errcode='22023'; end if;
    if resolution<>'entered' and reason='' then raise exception 'Resoluções sem entrada exigem justificativa.' using errcode='23514'; end if;
    if override_value is not null and reason='' then raise exception 'Override exige justificativa.' using errcode='23514'; end if;
    if resolution<>'entered' and override_value is not null then raise exception 'Override não é permitido para esta resolução.' using errcode='23514'; end if;
    if resolution='entered' and forecast.mce_method='volume' and (volume is null or volume<0 or volume<>trunc(volume) or volume>1000000000) then raise exception 'Volume real deve ser inteiro e não negativo.' using errcode='22023'; end if;
    if resolution='entered' and forecast.mce_method='direct' and (direct_value is null or abs(direct_value)>999999999999.99) then raise exception 'Informe o valor real.' using errcode='22023'; end if;
    if override_value is not null and abs(override_value)>999999999999.99 then raise exception 'Override excede o limite suportado.' using errcode='22023'; end if;
    if resolution<>'entered' then volume:=0; direct_value:=null; end if;
    calculated := case when resolution<>'entered' then 0 when override_value is not null then override_value
      when forecast.mce_method='volume' then round(volume*forecast.saving_per_unit,2) else direct_value end;
    insert into public.saving_actuals(idea_id,reference_month,actual_volume,saving_per_unit,actual_value,source,created_by,mce_resolution,direct_value,override_value,reason,notes,calculation_basis)
    values(forecast.idea_id,target_month,coalesce(volume,0),forecast.saving_per_unit,calculated,'MCE',actor.id,resolution,direct_value,override_value,reason,coalesce(entry->>'notes',''),forecast.calculation_basis)
    on conflict(idea_id,reference_month) do update set actual_volume=excluded.actual_volume,saving_per_unit=excluded.saving_per_unit,
      actual_value=excluded.actual_value,source=excluded.source,created_by=excluded.created_by,mce_resolution=excluded.mce_resolution,
      direct_value=excluded.direct_value,override_value=excluded.override_value,reason=excluded.reason,notes=excluded.notes,calculation_basis=excluded.calculation_basis;
  end loop;
  select coalesce(jsonb_agg(to_jsonb(a) order by a.idea_id),'[]'::jsonb) into after_rows from public.saving_actuals a where a.reference_month=target_month;
  insert into public.mce_month_closures(reference_month,status,revision,closed_at,closed_by,last_close_request)
  values(target_month,case when do_close then 'closed' else 'draft' end,expected+1,case when do_close then now() end,case when do_close then actor.id end,case when do_close then request end)
  on conflict(reference_month) do update set status=excluded.status,revision=excluded.revision,closed_at=excluded.closed_at,closed_by=excluded.closed_by,last_close_request=excluded.last_close_request,updated_at=now();
  insert into public.mce_events(reference_month,action,actor_id,actor_name,payload)
  values(target_month,case when do_close then 'month_closed' else 'month_saved' end,actor.id,actor.name,jsonb_build_object('entryCount',item_count,'revision',expected+1,'before',before_rows,'after',after_rows));
end;
$$;

create or replace function public.mce_reopen_month(reference_month date, reason text, expected_revision integer)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare actor public.profiles; current_row public.mce_month_closures;
begin
  perform pg_advisory_xact_lock(hashtext('mce-monthly-close'));
  actor := private.mce_assert_manager();
  if reference_month is null or extract(day from reference_month)<>1 or btrim(coalesce(reason,''))='' or expected_revision is null or expected_revision<0 then raise exception 'Mês, revisão e justificativa de reabertura são obrigatórios.' using errcode='22023'; end if;
  select * into current_row from public.mce_month_closures where mce_month_closures.reference_month=mce_reopen_month.reference_month for update;
  if current_row.status is distinct from 'closed' then raise exception 'Somente um mês fechado pode ser reaberto.' using errcode='55000'; end if;
  if current_row.revision<>expected_revision then raise exception 'Conflito de revisão. Recarregue o mês.' using errcode='40001'; end if;
  update public.mce_month_closures set status='draft',revision=revision+1,closed_at=null,closed_by=null,updated_at=now()
  where mce_month_closures.reference_month=mce_reopen_month.reference_month;
  insert into public.mce_events(reference_month,action,actor_id,actor_name,reason,payload)
  values(reference_month,'month_reopened',actor.id,actor.name,btrim(reason),jsonb_build_object('revision',expected_revision+1));
end;
$$;

revoke all on table public.mce_configurations, public.mce_month_closures, public.mce_events from anon;
grant select on table public.mce_configurations, public.mce_month_closures, public.mce_events to authenticated;
revoke all on function private.mce_assert_manager(), private.mce_guard_closed_month(), private.mce_audit_saving_change(), private.mce_events_immutable() from public, anon, authenticated;
revoke all on function public.mce_load(), public.mce_configure(jsonb), public.mce_save_month(jsonb), public.mce_reopen_month(date,text,integer) from public, anon;
grant execute on function public.mce_load(), public.mce_configure(jsonb), public.mce_save_month(jsonb), public.mce_reopen_month(date,text,integer) to authenticated;

do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    alter publication supabase_realtime add table public.mce_month_closures;
  end if;
end $$;

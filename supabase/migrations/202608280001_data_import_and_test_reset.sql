-- Data import, audit history and guarded test reset.

alter table public.squad_members add column external_key text;
alter table public.meetings add column external_key text;
alter table public.meeting_actions add column external_key text;

alter table public.squad_members add constraint squad_members_external_key_key unique (external_key);
alter table public.meetings add constraint meetings_external_key_key unique (external_key);
alter table public.meeting_actions add constraint meeting_actions_external_key_key unique (external_key);

create type public.import_status as enum ('completed', 'failed');

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  file_name text not null check (length(trim(file_name)) between 1 and 255),
  file_hash text not null check (file_hash ~ '^[a-f0-9]{64}$'),
  status public.import_status not null,
  total_rows integer not null default 0 check (total_rows between 0 and 5000),
  inserted_rows integer not null default 0 check (inserted_rows >= 0),
  updated_rows integer not null default 0 check (updated_rows >= 0),
  warning_count integer not null default 0 check (warning_count >= 0),
  summary jsonb not null default '{}'::jsonb,
  error_message text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_by_name text not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index import_jobs_created_at_idx on public.import_jobs (created_at desc);
create index import_jobs_created_by_idx on public.import_jobs (created_by, created_at desc);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings(key, value)
values ('environment', '{"stage":"test","allow_test_reset":true}'::jsonb);

alter table public.import_jobs enable row level security;
alter table public.app_settings enable row level security;

create policy "program managers read import jobs" on public.import_jobs
for select to authenticated using ((select public.can_manage_program()));
create policy "program managers create own import jobs" on public.import_jobs
for insert to authenticated with check ((select public.can_manage_program()) and created_by = (select auth.uid()));
create policy "authenticated read app settings" on public.app_settings
for select to authenticated using (true);
create policy "admins manage app settings" on public.app_settings
for all to authenticated
using ((select public.current_user_role()) = 'ADMIN')
with check ((select public.current_user_role()) = 'ADMIN');

-- New hosted projects no longer expose SQL-created tables automatically.
grant usage on schema public to authenticated;
grant select on public.departments, public.profiles, public.squads, public.squad_members,
  public.ideas, public.idea_status_history, public.idea_comments, public.idea_attachments,
  public.saving_forecasts, public.saving_actuals, public.mbi_tracking, public.meetings,
  public.meeting_attendees, public.meeting_actions, public.notifications, public.audit_logs,
  public.generated_reports, public.import_jobs, public.app_settings to authenticated;
grant insert, update on public.departments, public.squads, public.squad_members, public.ideas,
  public.idea_status_history, public.idea_comments, public.idea_attachments, public.saving_forecasts,
  public.saving_actuals, public.mbi_tracking, public.meetings, public.meeting_attendees,
  public.meeting_actions, public.notifications, public.generated_reports, public.import_jobs,
  public.app_settings to authenticated;
grant update on public.profiles to authenticated;
grant delete on public.ideas, public.generated_reports to authenticated;
grant insert on public.audit_logs to authenticated;
grant usage, select on sequence public.idea_code_sequence to authenticated;

create or replace function public.preview_program_import(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  total integer;
  updates jsonb;
  counts jsonb;
begin
  if coalesce((select public.current_user_role())::text, '') not in ('ADMIN', 'PRODUCTION_CONTROL') then
    raise exception 'Sem permissão para importar dados.' using errcode = '42501';
  end if;
  if jsonb_typeof(payload) <> 'object' then raise exception 'Payload de importação inválido.'; end if;

  select coalesce(sum(jsonb_array_length(coalesce(payload -> domain, '[]'::jsonb))), 0)::integer
  into total
  from unnest(array['departments','squads','members','ideas','forecasts','actuals','mbi','meetings','attendees','actions']) domain;
  if total = 0 or total > 5000 then raise exception 'A importação deve conter entre 1 e 5000 linhas.'; end if;

  counts := jsonb_build_object(
    'departments', jsonb_array_length(coalesce(payload->'departments','[]'::jsonb)),
    'squads', jsonb_array_length(coalesce(payload->'squads','[]'::jsonb)),
    'members', jsonb_array_length(coalesce(payload->'members','[]'::jsonb)),
    'ideas', jsonb_array_length(coalesce(payload->'ideas','[]'::jsonb)),
    'forecasts', jsonb_array_length(coalesce(payload->'forecasts','[]'::jsonb)),
    'actuals', jsonb_array_length(coalesce(payload->'actuals','[]'::jsonb)),
    'mbi', jsonb_array_length(coalesce(payload->'mbi','[]'::jsonb)),
    'meetings', jsonb_array_length(coalesce(payload->'meetings','[]'::jsonb)),
    'attendees', jsonb_array_length(coalesce(payload->'attendees','[]'::jsonb)),
    'actions', jsonb_array_length(coalesce(payload->'actions','[]'::jsonb))
  );

  updates := jsonb_build_object(
    'departments', (select count(*) from jsonb_array_elements(coalesce(payload->'departments','[]')) r join public.departments d on d.code=r->>'code'),
    'squads', (select count(*) from jsonb_array_elements(coalesce(payload->'squads','[]')) r join public.squads s on s.code=r->>'code'),
    'members', (select count(*) from jsonb_array_elements(coalesce(payload->'members','[]')) r join public.squad_members m on m.external_key=r->>'external_key'),
    'ideas', (select count(*) from jsonb_array_elements(coalesce(payload->'ideas','[]')) r join public.ideas i on i.code=r->>'code'),
    'forecasts', (select count(*) from jsonb_array_elements(coalesce(payload->'forecasts','[]')) r join public.ideas i on i.code=r->>'idea_code' join public.saving_forecasts f on f.idea_id=i.id and f.reference_month=(r->>'reference_month')::date),
    'actuals', (select count(*) from jsonb_array_elements(coalesce(payload->'actuals','[]')) r join public.ideas i on i.code=r->>'idea_code' join public.saving_actuals a on a.idea_id=i.id and a.reference_month=(r->>'reference_month')::date),
    'mbi', (select count(*) from jsonb_array_elements(coalesce(payload->'mbi','[]')) r join public.ideas i on i.code=r->>'idea_code' join public.mbi_tracking m on m.idea_id=i.id),
    'meetings', (select count(*) from jsonb_array_elements(coalesce(payload->'meetings','[]')) r join public.meetings m on m.external_key=r->>'external_key'),
    'attendees', (select count(*) from jsonb_array_elements(coalesce(payload->'attendees','[]')) r join public.meetings m on m.external_key=r->>'meeting_key' join public.meeting_attendees a on a.meeting_id=m.id and a.attendee_name=r->>'attendee_name'),
    'actions', (select count(*) from jsonb_array_elements(coalesce(payload->'actions','[]')) r join public.meeting_actions a on a.external_key=r->>'external_key')
  );
  return jsonb_build_object('totalRows', total, 'counts', counts, 'updates', updates);
end;
$$;

create or replace function public.apply_program_import(
  payload jsonb,
  file_name text,
  file_hash text,
  warning_count integer default 0
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r jsonb;
  preview jsonb;
  target_id uuid;
  meeting_target_id uuid;
  idea_target_id uuid;
  inserted integer;
  updated integer;
  job public.import_jobs;
begin
  if not pg_try_advisory_xact_lock(hashtext('cost_reduction_program_import')) then
    raise exception 'Outra importação está em andamento. Tente novamente em instantes.' using errcode = '55P03';
  end if;
  if file_hash !~ '^[a-f0-9]{64}$' then raise exception 'Hash do arquivo inválido.'; end if;
  preview := public.preview_program_import(payload);
  select coalesce(sum(value::integer),0) into updated from jsonb_each_text(preview->'updates');
  inserted := (preview->>'totalRows')::integer - updated;

  for r in select value from jsonb_array_elements(coalesce(payload->'departments','[]'::jsonb)) loop
    insert into public.departments(code,name,active) values (r->>'code',r->>'name',coalesce((r->>'active')::boolean,true))
    on conflict(code) do update set name=excluded.name,active=excluded.active;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(payload->'squads','[]'::jsonb)) loop
    insert into public.squads(code,name,annual_target,active) values (r->>'code',r->>'name',coalesce((r->>'annual_target')::numeric,0),coalesce((r->>'active')::boolean,true))
    on conflict(code) do update set name=excluded.name,annual_target=excluded.annual_target,active=excluded.active;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(payload->'members','[]'::jsonb)) loop
    select id into target_id from public.squads where code=r->>'squad_code';
    if target_id is null then raise exception 'Squad inexistente para membro: %', r->>'squad_code'; end if;
    insert into public.squad_members(external_key,squad_id,member_name,department_id,member_role,joined_at,active)
    values(r->>'external_key',target_id,r->>'member_name',(select id from public.departments where code=r->>'department_code'),coalesce(r->>'member_role','Membro'),coalesce((r->>'joined_at')::date,current_date),coalesce((r->>'active')::boolean,true))
    on conflict(external_key) do update set squad_id=excluded.squad_id,member_name=excluded.member_name,department_id=excluded.department_id,member_role=excluded.member_role,joined_at=excluded.joined_at,active=excluded.active;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(payload->'ideas','[]'::jsonb)) loop
    select id into target_id from public.squads where code=r->>'squad_code';
    if target_id is null then raise exception 'Squad inexistente para ideia %: %', r->>'code', r->>'squad_code'; end if;
    insert into public.ideas(code,mbi_id,title,description,category,idea_type,status,squad_id,department_id,department_name,owner_name,creator_profile_id,expected_saving,approved_saving,forecast_saving,actual_saving,submitted_at,planned_implementation,actual_implementation,validation_method,priority,risk,tags,created_at)
    values(r->>'code',nullif(r->>'mbi_id',''),r->>'title',coalesce(r->>'description',''),r->>'category',(r->>'idea_type')::public.idea_type,coalesce(r->>'status','Draft')::public.idea_status,target_id,(select id from public.departments where code=r->>'department_code'),(select name from public.departments where code=r->>'department_code'),r->>'owner_name',(select auth.uid()),coalesce((r->>'expected_saving')::numeric,0),coalesce((r->>'approved_saving')::numeric,0),coalesce((r->>'forecast_saving')::numeric,0),coalesce((r->>'actual_saving')::numeric,0),nullif(r->>'submitted_at','')::timestamptz,nullif(r->>'planned_implementation','')::date,nullif(r->>'actual_implementation','')::date,nullif(r->>'validation_method',''),coalesce(r->>'priority','Média')::public.priority_level,coalesce(r->>'risk','Médio')::public.risk_level,case when nullif(r->>'tags','') is null then '{}'::text[] else string_to_array(r->>'tags',',') end,coalesce((r->>'created_at')::timestamptz,now()))
    on conflict(code) do update set mbi_id=excluded.mbi_id,title=excluded.title,description=excluded.description,category=excluded.category,idea_type=excluded.idea_type,status=excluded.status,squad_id=excluded.squad_id,department_id=excluded.department_id,department_name=excluded.department_name,owner_name=excluded.owner_name,expected_saving=excluded.expected_saving,approved_saving=excluded.approved_saving,forecast_saving=excluded.forecast_saving,actual_saving=excluded.actual_saving,submitted_at=excluded.submitted_at,planned_implementation=excluded.planned_implementation,actual_implementation=excluded.actual_implementation,validation_method=excluded.validation_method,priority=excluded.priority,risk=excluded.risk,tags=excluded.tags;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(payload->'forecasts','[]'::jsonb)) loop
    select id into idea_target_id from public.ideas where code=r->>'idea_code';
    if idea_target_id is null then raise exception 'Ideia inexistente no forecast: %', r->>'idea_code'; end if;
    insert into public.saving_forecasts(idea_id,reference_month,planned_volume,saving_per_unit,forecast_value,carry_over_value,source,created_by)
    values(idea_target_id,(r->>'reference_month')::date,coalesce((r->>'planned_volume')::numeric,0),coalesce((r->>'saving_per_unit')::numeric,0),coalesce((r->>'forecast_value')::numeric,0),coalesce((r->>'carry_over_value')::numeric,0),coalesce(r->>'source','MCE'),(select auth.uid()))
    on conflict(idea_id,reference_month) do update set planned_volume=excluded.planned_volume,saving_per_unit=excluded.saving_per_unit,forecast_value=excluded.forecast_value,carry_over_value=excluded.carry_over_value,source=excluded.source;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(payload->'actuals','[]'::jsonb)) loop
    select id into idea_target_id from public.ideas where code=r->>'idea_code';
    if idea_target_id is null then raise exception 'Ideia inexistente no actual: %', r->>'idea_code'; end if;
    insert into public.saving_actuals(idea_id,reference_month,actual_volume,saving_per_unit,actual_value,source,created_by)
    values(idea_target_id,(r->>'reference_month')::date,coalesce((r->>'actual_volume')::numeric,0),coalesce((r->>'saving_per_unit')::numeric,0),coalesce((r->>'actual_value')::numeric,0),coalesce(r->>'source','MCE'),(select auth.uid()))
    on conflict(idea_id,reference_month) do update set actual_volume=excluded.actual_volume,saving_per_unit=excluded.saving_per_unit,actual_value=excluded.actual_value,source=excluded.source;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(payload->'mbi','[]'::jsonb)) loop
    select id into idea_target_id from public.ideas where code=r->>'idea_code';
    if idea_target_id is null then raise exception 'Ideia inexistente no MBI: %', r->>'idea_code'; end if;
    insert into public.mbi_tracking(idea_id,status,owner_name,planned_date,registered_at,pending_reason,note,sla_days)
    values(idea_target_id,coalesce(r->>'status','Not Started')::public.mbi_status,r->>'owner_name',nullif(r->>'planned_date','')::date,nullif(r->>'registered_at','')::timestamptz,nullif(r->>'pending_reason',''),nullif(r->>'note',''),coalesce((r->>'sla_days')::integer,7))
    on conflict(idea_id) do update set status=excluded.status,owner_name=excluded.owner_name,planned_date=excluded.planned_date,registered_at=excluded.registered_at,pending_reason=excluded.pending_reason,note=excluded.note,sla_days=excluded.sla_days;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(payload->'meetings','[]'::jsonb)) loop
    select id into target_id from public.squads where code=r->>'squad_code';
    if target_id is null then raise exception 'Squad inexistente para reunião: %', r->>'squad_code'; end if;
    insert into public.meetings(external_key,title,squad_id,meeting_type,meeting_date,start_time,agenda,notes,minutes,status,created_by)
    values(r->>'external_key',r->>'title',target_id,(r->>'meeting_type')::public.meeting_type,(r->>'meeting_date')::date,(r->>'start_time')::time,case when nullif(r->>'agenda','') is null then '[]'::jsonb else to_jsonb(string_to_array(r->>'agenda',';')) end,nullif(r->>'notes',''),nullif(r->>'minutes',''),coalesce(r->>'status','Agendada')::public.meeting_status,(select auth.uid()))
    on conflict(external_key) do update set title=excluded.title,squad_id=excluded.squad_id,meeting_type=excluded.meeting_type,meeting_date=excluded.meeting_date,start_time=excluded.start_time,agenda=excluded.agenda,notes=excluded.notes,minutes=excluded.minutes,status=excluded.status;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(payload->'attendees','[]'::jsonb)) loop
    select id into meeting_target_id from public.meetings where external_key=r->>'meeting_key';
    if meeting_target_id is null then raise exception 'Reunião inexistente para participante: %', r->>'meeting_key'; end if;
    insert into public.meeting_attendees(meeting_id,attendee_name,attended) values(meeting_target_id,r->>'attendee_name',nullif(r->>'attended','')::boolean)
    on conflict(meeting_id,attendee_name) do update set attended=excluded.attended;
  end loop;
  for r in select value from jsonb_array_elements(coalesce(payload->'actions','[]'::jsonb)) loop
    select id into target_id from public.squads where code=r->>'squad_code';
    select id into meeting_target_id from public.meetings where external_key=r->>'meeting_key';
    select id into idea_target_id from public.ideas where code=r->>'idea_code';
    if target_id is null then raise exception 'Squad inexistente para ação: %', r->>'squad_code'; end if;
    insert into public.meeting_actions(external_key,description,origin,meeting_id,idea_id,squad_id,owner_name,priority,status,due_date,completed_at)
    values(r->>'external_key',r->>'description',coalesce(r->>'origin','Programa'),meeting_target_id,idea_target_id,target_id,r->>'owner_name',coalesce(r->>'priority','Média')::public.priority_level,coalesce(r->>'status','Open')::public.action_status,(r->>'due_date')::date,nullif(r->>'completed_at','')::timestamptz)
    on conflict(external_key) do update set description=excluded.description,origin=excluded.origin,meeting_id=excluded.meeting_id,idea_id=excluded.idea_id,squad_id=excluded.squad_id,owner_name=excluded.owner_name,priority=excluded.priority,status=excluded.status,due_date=excluded.due_date,completed_at=excluded.completed_at;
  end loop;

  insert into public.import_jobs(file_name,file_hash,status,total_rows,inserted_rows,updated_rows,warning_count,summary,created_by,created_by_name,completed_at)
  values(file_name,file_hash,'completed',(preview->>'totalRows')::integer,inserted,updated,greatest(warning_count,0),preview,(select auth.uid()),(select name from public.profiles where id=(select auth.uid())),now()) returning * into job;
  insert into public.audit_logs(actor_id,entity_type,entity_id,action,after_data) values((select auth.uid()),'import_job',job.id,'IMPORT_COMPLETED',preview);
  return jsonb_build_object('id',job.id,'insertedRows',inserted,'updatedRows',updated,'totalRows',job.total_rows,'status',job.status);
end;
$$;

create or replace function public.record_import_failure(file_name text,file_hash text,total_rows integer,error_message text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare job_id uuid;
begin
  if coalesce((select public.current_user_role())::text, '') not in ('ADMIN','PRODUCTION_CONTROL') then raise exception 'Sem permissão.' using errcode='42501'; end if;
  insert into public.import_jobs(file_name,file_hash,status,total_rows,error_message,created_by,created_by_name,completed_at)
  values(left(file_name,255),file_hash,'failed',least(greatest(total_rows,0),5000),left(error_message,2000),(select auth.uid()),(select name from public.profiles where id=(select auth.uid())),now()) returning id into job_id;
  return job_id;
end $$;

create or replace function public.preview_test_data_reset()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare enabled boolean;
begin
  if (select public.current_user_role()) is distinct from 'ADMIN' then raise exception 'Somente administradores podem limpar dados.' using errcode='42501'; end if;
  select coalesce((value->>'allow_test_reset')::boolean,false) into enabled from public.app_settings where key='environment';
  return jsonb_build_object('enabled',enabled,'counts',jsonb_build_object(
    'ideas',(select count(*) from public.ideas),'meetings',(select count(*) from public.meetings),
    'actions',(select count(*) from public.meeting_actions),'notifications',(select count(*) from public.notifications),
    'reports',(select count(*) from public.generated_reports),'imports',(select count(*) from public.import_jobs)
  ));
end $$;

create or replace function public.reset_test_data(confirmation text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare caller uuid := (select auth.uid()); caller_role public.user_role; enabled boolean; paths jsonb; deleted jsonb;
begin
  if caller is null then raise exception 'Sessão inválida.' using errcode='42501'; end if;
  select p.role into caller_role from public.profiles p where p.id=caller and p.active=true;
  if caller_role is distinct from 'ADMIN' then raise exception 'Somente administradores podem limpar dados.' using errcode='42501'; end if;
  select coalesce((s.value->>'allow_test_reset')::boolean,false) into enabled from public.app_settings s where s.key='environment';
  if enabled is distinct from true then raise exception 'A limpeza está desabilitada para este ambiente.' using errcode='42501'; end if;
  if confirmation <> 'LIMPAR DADOS DE TESTE' then raise exception 'Frase de confirmação inválida.'; end if;

  select coalesce(jsonb_agg(storage_path) filter(where storage_path is not null),'[]'::jsonb) into paths from public.generated_reports;
  deleted := jsonb_build_object('ideas',(select count(*) from public.ideas),'meetings',(select count(*) from public.meetings),'actions',(select count(*) from public.meeting_actions),'notifications',(select count(*) from public.notifications),'reports',(select count(*) from public.generated_reports),'imports',(select count(*) from public.import_jobs));
  delete from public.meeting_actions;
  delete from public.meetings;
  delete from public.notifications;
  delete from public.generated_reports;
  delete from public.ideas;
  delete from public.import_jobs;
  delete from public.audit_logs;
  perform setval('public.idea_code_sequence',1,false);
  insert into public.audit_logs(actor_id,entity_type,action,after_data) values(caller,'program_data','RESET_TEST_DATA',deleted);
  return jsonb_build_object('deleted',deleted,'storagePaths',paths);
end $$;

revoke execute on function public.preview_program_import(jsonb) from public, anon;
revoke execute on function public.apply_program_import(jsonb,text,text,integer) from public, anon;
revoke execute on function public.record_import_failure(text,text,integer,text) from public, anon;
revoke execute on function public.preview_test_data_reset() from public, anon;
revoke execute on function public.reset_test_data(text) from public, anon;
grant execute on function public.preview_program_import(jsonb), public.apply_program_import(jsonb,text,text,integer),
  public.record_import_failure(text,text,integer,text), public.preview_test_data_reset(), public.reset_test_data(text) to authenticated;

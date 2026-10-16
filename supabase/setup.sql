-- Cost Reduction Program - Supabase setup
-- Execute this file once in a new Supabase project SQL Editor.
-- It combines the migrations and seed in dependency order.

begin;

create extension if not exists "pgcrypto";

create type public.user_role as enum ('ADMIN','PRODUCTION_CONTROL','SQUAD_LEADER','SQUAD_MEMBER','VIEWER');
create type public.idea_type as enum ('Package','Parts','Process');
create type public.idea_status as enum ('Brainstorm (LI1)','Registrada (LI2)','Com Saving Estimado (LI3)','Aprovadas (LI4)','Implementadas (LI5)');
create type public.priority_level as enum ('Baixa','MÃ©dia','Alta','CrÃ­tica');
create type public.risk_level as enum ('Baixo','MÃ©dio','Alto');
create type public.mbi_status as enum ('Not Started','Pending','In Progress','Registered','Validated','Issue');
create type public.meeting_type as enum ('Brainstorm','Out of Doors','Follow Up','General');
create type public.meeting_status as enum ('Agendada','ConcluÃ­da','Cancelada');
create type public.action_status as enum ('Open','In Progress','Blocked','Completed','Cancelled');

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  role public.user_role not null default 'VIEWER',
  department_id uuid references public.departments(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.squads (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  leader_profile_id uuid references public.profiles(id) on delete set null,
  annual_target numeric(15,2) not null default 0 check (annual_target >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.squad_members (
  id uuid primary key default gen_random_uuid(),
  squad_id uuid not null references public.squads(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  member_name text not null,
  department_id uuid references public.departments(id) on delete set null,
  member_role text not null default 'Membro',
  joined_at date not null default current_date,
  left_at date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint squad_member_dates check (left_at is null or left_at >= joined_at)
);

create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  mbi_id text unique,
  title text not null,
  description text not null default '',
  category text not null,
  idea_type public.idea_type not null,
  status public.idea_status not null default 'Brainstorm (LI1)',
  squad_id uuid not null references public.squads(id) on delete restrict,
  department_id uuid references public.departments(id) on delete set null,
  department_name text,
  owner_profile_id uuid references public.profiles(id) on delete set null,
  owner_name text not null,
  creator_profile_id uuid references public.profiles(id) on delete set null,
  expected_saving numeric(15,2) not null default 0 check (expected_saving >= 0),
  approved_saving numeric(15,2) not null default 0 check (approved_saving >= 0),
  forecast_saving numeric(15,2) not null default 0 check (forecast_saving >= 0),
  actual_saving numeric(15,2) not null default 0 check (actual_saving >= 0),
  submitted_at timestamptz,
  planned_implementation date,
  actual_implementation date,
  validation_method text,
  validation_data jsonb not null default '{}'::jsonb,
  priority public.priority_level not null default 'MÃ©dia',
  risk public.risk_level not null default 'MÃ©dio',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.validate_idea_mbi_id()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.mbi_id is not null and (
    new.mbi_id !~ '^MBI-([1-9]|1[0-2])-[0-9]{4}-[0-9]{4}$'
    or right(new.mbi_id, 4)::integer not between 1 and 9999
  ) then
    raise exception 'MBI inválido: %. Use MBI-mês-ano-0000, com número entre 0001 e 9999.', new.mbi_id
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger validate_idea_mbi_id_before_write
before insert or update of mbi_id on public.ideas
for each row execute function public.validate_idea_mbi_id();

revoke execute on function public.validate_idea_mbi_id() from public, anon, authenticated;

create table public.idea_status_history (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  from_status public.idea_status,
  to_status public.idea_status not null,
  changed_by uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create table public.idea_comments (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  content text not null check (length(trim(content)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.idea_attachments (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  attachment_kind text not null default 'general' check (attachment_kind in ('before', 'after', 'general')),
  file_name text not null,
  storage_path text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.saving_forecasts (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  reference_month date not null check (extract(day from reference_month) = 1),
  planned_volume numeric(15,3) not null default 0,
  saving_per_unit numeric(15,6) not null default 0,
  forecast_value numeric(15,2) not null default 0,
  carry_over_value numeric(15,2) not null default 0,
  source text not null default 'MCE',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (idea_id, reference_month)
);

create table public.saving_actuals (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  reference_month date not null check (extract(day from reference_month) = 1),
  actual_volume numeric(15,3) not null default 0,
  saving_per_unit numeric(15,6) not null default 0,
  actual_value numeric(15,2) not null default 0,
  source text not null default 'MCE',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (idea_id, reference_month)
);

create table public.mbi_tracking (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null unique references public.ideas(id) on delete cascade,
  status public.mbi_status not null default 'Not Started',
  owner_profile_id uuid references public.profiles(id) on delete set null,
  owner_name text not null,
  planned_date date,
  registered_at timestamptz,
  pending_reason text,
  note text,
  sla_days integer not null default 7 check (sla_days >= 0),
  current_situation_en text,
  proposed_situation_en text,
  expected_result_en text,
  saving_calculation_en text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  squad_id uuid not null references public.squads(id) on delete restrict,
  meeting_type public.meeting_type not null,
  meeting_date date not null,
  start_time time not null,
  agenda jsonb not null default '[]'::jsonb,
  notes text,
  minutes text,
  status public.meeting_status not null default 'Agendada',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.meeting_attendees (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  attendee_name text not null,
  attended boolean,
  created_at timestamptz not null default now(),
  unique (meeting_id, attendee_name)
);

create table public.meeting_actions (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  origin text not null default 'ReuniÃ£o',
  meeting_id uuid references public.meetings(id) on delete set null,
  idea_id uuid references public.ideas(id) on delete set null,
  squad_id uuid not null references public.squads(id) on delete restrict,
  owner_profile_id uuid references public.profiles(id) on delete set null,
  owner_name text not null,
  priority public.priority_level not null default 'MÃ©dia',
  status public.action_status not null default 'Open',
  due_date date not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  notification_type text not null default 'info',
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index ideas_status_idx on public.ideas(status);
create index ideas_squad_idx on public.ideas(squad_id);
create index ideas_owner_idx on public.ideas(owner_profile_id);
create index ideas_type_idx on public.ideas(idea_type);
create index ideas_created_at_idx on public.ideas(created_at desc);
create index history_idea_date_idx on public.idea_status_history(idea_id, created_at desc);
create index idea_attachments_idea_idx on public.idea_attachments(idea_id);
create unique index idea_attachments_evidence_kind_uidx on public.idea_attachments(idea_id, attachment_kind) where attachment_kind in ('before', 'after');
create index forecast_month_idx on public.saving_forecasts(reference_month);
create index actual_month_idx on public.saving_actuals(reference_month);
create index meetings_squad_date_idx on public.meetings(squad_id, meeting_date);
create index actions_status_due_idx on public.meeting_actions(status, due_date);
create index notifications_recipient_idx on public.notifications(recipient_id, read_at, created_at desc);
create index audit_entity_idx on public.audit_logs(entity_type, entity_id, created_at desc);

create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

do $$ declare table_name text; begin
  foreach table_name in array array['departments','profiles','squads','ideas','idea_comments','saving_forecasts','saving_actuals','mbi_tracking','meetings','meeting_actions'] loop
    execute format('create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', table_name, table_name);
  end loop;
end $$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id,name,email,role)
  values(new.id,coalesce(new.raw_user_meta_data->>'name',split_part(new.email,'@',1)),new.email,'VIEWER')
  on conflict(id) do nothing;
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter publication supabase_realtime add table public.ideas;
alter publication supabase_realtime add table public.saving_forecasts;
alter publication supabase_realtime add table public.saving_actuals;
alter publication supabase_realtime add table public.meeting_actions;
alter publication supabase_realtime add table public.notifications;

create or replace function public.current_user_role() returns public.user_role language sql stable security definer set search_path=public as $$
  select role from public.profiles where id = auth.uid() and active = true;
$$;
create or replace function public.can_manage_program() returns boolean language sql stable security definer set search_path=public as $$
  select coalesce(public.current_user_role() in ('ADMIN','PRODUCTION_CONTROL'), false);
$$;
create or replace function public.is_squad_member(target_squad uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.squad_members where squad_id=target_squad and profile_id=auth.uid() and active=true);
$$;

alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.squads enable row level security;
alter table public.squad_members enable row level security;
alter table public.ideas enable row level security;
alter table public.idea_status_history enable row level security;
alter table public.idea_comments enable row level security;
alter table public.idea_attachments enable row level security;
alter table public.saving_forecasts enable row level security;
alter table public.saving_actuals enable row level security;
alter table public.mbi_tracking enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_attendees enable row level security;
alter table public.meeting_actions enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

create policy "authenticated read departments" on public.departments for select to authenticated using (true);
create policy "program managers write departments" on public.departments for all to authenticated using (public.can_manage_program()) with check (public.can_manage_program());
create policy "authenticated read active profiles" on public.profiles for select to authenticated using (active or id=auth.uid());
create policy "users update own profile" on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
create policy "admins manage profiles" on public.profiles for all to authenticated using (public.current_user_role()='ADMIN') with check (public.current_user_role()='ADMIN');
create policy "authenticated read squads" on public.squads for select to authenticated using (true);
create policy "program managers write squads" on public.squads for all to authenticated using (public.can_manage_program()) with check (public.can_manage_program());
create policy "authenticated read memberships" on public.squad_members for select to authenticated using (true);
create policy "program managers write memberships" on public.squad_members for all to authenticated using (public.can_manage_program()) with check (public.can_manage_program());

create policy "authenticated read ideas" on public.ideas for select to authenticated using (true);
create policy "authorized create ideas" on public.ideas for insert to authenticated with check (public.current_user_role() in ('ADMIN','PRODUCTION_CONTROL','SQUAD_LEADER','SQUAD_MEMBER'));
create policy "authorized update ideas" on public.ideas for update to authenticated using (public.can_manage_program() or public.is_squad_member(squad_id) or owner_profile_id=auth.uid()) with check (public.can_manage_program() or public.is_squad_member(squad_id) or owner_profile_id=auth.uid());
create policy "admins delete ideas" on public.ideas for delete to authenticated using (public.current_user_role()='ADMIN');
create policy "authenticated read idea history" on public.idea_status_history for select to authenticated using (true);
create policy "authorized add idea history" on public.idea_status_history for insert to authenticated with check (public.current_user_role()<>'VIEWER');
create policy "authenticated read comments" on public.idea_comments for select to authenticated using (true);
create policy "authors add comments" on public.idea_comments for insert to authenticated with check (author_id=auth.uid());
create policy "authors manage comments" on public.idea_comments for update to authenticated using (author_id=auth.uid()) with check (author_id=auth.uid());
create policy "authenticated read attachments" on public.idea_attachments for select to authenticated using (true);
create policy "authorized add attachments" on public.idea_attachments for insert to authenticated with check (uploaded_by=(select auth.uid()) and public.current_user_role()<>'VIEWER' and exists(select 1 from public.ideas where ideas.id=idea_attachments.idea_id and (public.can_manage_program() or public.is_squad_member(ideas.squad_id) or ideas.owner_profile_id=(select auth.uid()))));
create policy "authorized update attachments" on public.idea_attachments for update to authenticated using (exists(select 1 from public.ideas where ideas.id=idea_attachments.idea_id and (public.can_manage_program() or public.is_squad_member(ideas.squad_id) or ideas.owner_profile_id=(select auth.uid())))) with check (uploaded_by=(select auth.uid()) and exists(select 1 from public.ideas where ideas.id=idea_attachments.idea_id and (public.can_manage_program() or public.is_squad_member(ideas.squad_id) or ideas.owner_profile_id=(select auth.uid()))));
create policy "authorized delete attachments" on public.idea_attachments for delete to authenticated using (exists(select 1 from public.ideas where ideas.id=idea_attachments.idea_id and (public.can_manage_program() or public.is_squad_member(ideas.squad_id) or ideas.owner_profile_id=(select auth.uid()))));
grant select, insert, update, delete on public.idea_attachments to authenticated;

create policy "authenticated read forecasts" on public.saving_forecasts for select to authenticated using (true);
create policy "financial managers write forecasts" on public.saving_forecasts for all to authenticated using (public.can_manage_program()) with check (public.can_manage_program());
create policy "authenticated read actuals" on public.saving_actuals for select to authenticated using (true);
create policy "financial managers write actuals" on public.saving_actuals for all to authenticated using (public.can_manage_program()) with check (public.can_manage_program());
create policy "authenticated read mbi" on public.mbi_tracking for select to authenticated using (true);
create policy "program managers write mbi" on public.mbi_tracking for all to authenticated using (public.can_manage_program()) with check (public.can_manage_program());

create policy "authenticated read meetings" on public.meetings for select to authenticated using (true);
create policy "authorized create meetings" on public.meetings for insert to authenticated with check (public.can_manage_program() or public.is_squad_member(squad_id));
create policy "authorized update meetings" on public.meetings for update to authenticated using (public.can_manage_program() or public.is_squad_member(squad_id)) with check (public.can_manage_program() or public.is_squad_member(squad_id));
create policy "authenticated read attendees" on public.meeting_attendees for select to authenticated using (true);
create policy "meeting managers write attendees" on public.meeting_attendees for all to authenticated using (public.current_user_role()<>'VIEWER') with check (public.current_user_role()<>'VIEWER');
create policy "authenticated read actions" on public.meeting_actions for select to authenticated using (true);
create policy "authorized create actions" on public.meeting_actions for insert to authenticated with check (public.current_user_role()<>'VIEWER');
create policy "authorized update actions" on public.meeting_actions for update to authenticated using (public.can_manage_program() or owner_profile_id=auth.uid() or public.is_squad_member(squad_id)) with check (public.can_manage_program() or owner_profile_id=auth.uid() or public.is_squad_member(squad_id));

create policy "users read own notifications" on public.notifications for select to authenticated using (recipient_id=auth.uid());
create policy "users update own notifications" on public.notifications for update to authenticated using (recipient_id=auth.uid()) with check (recipient_id=auth.uid());
create policy "program managers create notifications" on public.notifications for insert to authenticated with check (public.can_manage_program());
create policy "admins read audit logs" on public.audit_logs for select to authenticated using (public.current_user_role()='ADMIN');
create policy "authenticated create audit logs" on public.audit_logs for insert to authenticated with check (actor_id=auth.uid());

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.can_manage_program() to authenticated;
grant execute on function public.is_squad_member(uuid) to authenticated;

create type public.report_type as enum ('executive-summary','ideas','saving-mce','actions');
create type public.report_status as enum ('generating','completed','failed');

create table public.generated_reports (
  id uuid primary key default gen_random_uuid(),
  report_type public.report_type not null,
  name text not null,
  filters jsonb not null default '{}'::jsonb,
  status public.report_status not null default 'generating',
  generated_by uuid not null references public.profiles(id) on delete restrict,
  generated_by_name text not null,
  file_name text,
  storage_path text unique,
  mime_type text not null default 'application/pdf',
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint completed_report_has_file check (status <> 'completed' or (storage_path is not null and file_name is not null and completed_at is not null))
);

create index generated_reports_created_idx on public.generated_reports(created_at desc);
create index generated_reports_type_status_idx on public.generated_reports(report_type,status);
alter table public.generated_reports enable row level security;

create or replace function public.can_export_reports() returns boolean language sql stable security definer set search_path=public as $$
  select coalesce(public.current_user_role() in ('ADMIN','PRODUCTION_CONTROL','SQUAD_LEADER','VIEWER'), false);
$$;

create policy "authorized read generated reports" on public.generated_reports for select to authenticated using (public.can_export_reports());
create policy "authorized create generated reports" on public.generated_reports for insert to authenticated with check (public.can_export_reports() and generated_by=auth.uid() and status='generating');
create policy "authors finish generated reports" on public.generated_reports for update to authenticated using (public.can_export_reports() and generated_by=auth.uid() and status='generating') with check (generated_by=auth.uid() and status in ('completed','failed'));
create policy "admins delete generated reports" on public.generated_reports for delete to authenticated using (public.current_user_role()='ADMIN');

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('generated-reports','generated-reports',false,15728640,array['application/pdf'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy "authorized download generated report files" on storage.objects for select to authenticated using (bucket_id='generated-reports' and public.can_export_reports());
create policy "authors upload generated report files" on storage.objects for insert to authenticated with check (bucket_id='generated-reports' and public.can_export_reports() and (storage.foldername(name))[1]=auth.uid()::text);
create policy "authors clean partial report files" on storage.objects for delete to authenticated using (bucket_id='generated-reports' and ((storage.foldername(name))[1]=auth.uid()::text or public.current_user_role()='ADMIN'));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('idea-evidence','idea-evidence',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy "authenticated read idea evidence files" on storage.objects for select to authenticated using (bucket_id='idea-evidence');
create policy "authorized upload idea evidence files" on storage.objects for insert to authenticated with check (bucket_id='idea-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.ideas where ideas.id::text=(storage.foldername(name))[2] and (public.can_manage_program() or public.is_squad_member(ideas.squad_id) or ideas.owner_profile_id=(select auth.uid()))));
create policy "authorized delete idea evidence files" on storage.objects for delete to authenticated using (bucket_id='idea-evidence' and exists(select 1 from public.ideas where ideas.id::text=(storage.foldername(name))[2] and (public.can_manage_program() or public.is_squad_member(ideas.squad_id) or ideas.owner_profile_id=(select auth.uid()))));

grant execute on function public.can_export_reports() to authenticated;

insert into public.departments(code,name) values
('PC','Production Control'),('SPEC','Specifications'),('MT','Materials'),('PCP','Production Planning and Control'),('QA','Quality Assurance'),('CO','Cost Optimization')
on conflict(code) do update set name=excluded.name;

insert into public.squads(code,name,annual_target) values
('S01','SQUAD 01',1500000),('S02','SQUAD 02',1575000),('S03','SQUAD 03',1650000),('S04','SQUAD 04',1725000),
('S05','SQUAD 05',1800000),('S06','SQUAD 06',1900000),('S07','SQUAD 07',1950000),('S08','SQUAD 08',2025000)
on conflict(code) do update set name=excluded.name,annual_target=excluded.annual_target;

with members(squad_code,member_name,department_code,member_role) as (values
('S01','Lucas Alfonso Brigatto','PC','LÃ­der'),('S01','Felipe Vizentin Maia','SPEC','Membro'),('S01','Lucas Almeida Franco','MT','Membro'),('S01','Matheus de Lima Macedo','PCP','Membro'),('S01','Arthur Locatelli Santurbano','QA','Membro'),
('S02','Sergio Henrique Pinto','PC','LÃ­der'),('S02','Thierry Franco Monteiro','SPEC','Membro'),('S02','Gabriel Mendes Gozzer','MT','Membro'),('S02','Caio Marchesani Schoereder','PCP','Membro'),('S02','Lucas de Oliveira Rodrigues','QA','Membro'),('S02','Rayan Queiroz Harder','CO','Membro'),
('S03','Leandro Zaidan Nunes','PC','LÃ­der'),('S03','Jessica Pereira da Silva','SPEC','Membro'),('S03','Felipe Freire Ramos','MT','Membro'),('S03','Tiago da Silva de Lara','PCP','Membro'),('S03','Julio Cesar Barreiro de Lima','QA','Membro'),
('S04','Debora Vitoria Oliveira Medeiros','PC','LÃ­der'),('S04','Ramon Victor Fortes','SPEC','Membro'),('S04','Ricardo Martins dos Santos','MT','Membro'),('S04','Linda Helena Coutinho Andraues','PCP','Membro'),('S04','Felipe Gregolin','QA','Membro'),
('S05','Thiago Cazemiro Almeida Pina','PC','LÃ­der'),('S05','Raphael Garcia Domingues','SPEC','Membro'),('S05','Maria Fernanda Baptista de Oliveira','MT','Membro'),('S05','Levi Buck Borges','PCP','Membro'),('S05','Rafael Tezoto','QA','Membro'),('S05','Kaue Rossato','CO','Membro'),
('S06','Douglas Demaret Black Neto','PC','LÃ­der'),('S06','Giovanni Gustavo Gobbo','SPEC','Membro'),('S06','Henrique ZandonÃ¡ Berto','MT','Membro'),('S06','Lucas Dias do Val','PCP','Membro'),('S06','Eric Tadeu Reis','QA','Membro'),
('S07','Daniela Resende Lima','PC','LÃ­der'),('S07','Monique de Godoi Ribeiro','SPEC','Membro'),('S07','Rodrigo Carradore','MT','Membro'),('S07','Moises Kwon','QA','Membro'),
('S08','Samuel de Francisco Lazarim','PC','LÃ­der'),('S08','Fabio Giordani','SPEC','Membro'),('S08','Henrique ZandonÃ¡ Berto','MT','Membro'))
insert into public.squad_members(squad_id,member_name,department_id,member_role)
select s.id,m.member_name,d.id,m.member_role from members m join public.squads s on s.code=m.squad_code join public.departments d on d.code=m.department_code
where not exists(select 1 from public.squad_members sm where sm.squad_id=s.id and sm.member_name=m.member_name);

commit;

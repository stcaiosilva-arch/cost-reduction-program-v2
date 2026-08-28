create extension if not exists "pgcrypto";

create type public.user_role as enum ('ADMIN','PRODUCTION_CONTROL','SQUAD_LEADER','SQUAD_MEMBER','VIEWER');
create type public.idea_type as enum ('Package','Parts','Process');
create type public.idea_status as enum ('Draft','Submitted','Under Analysis','Validation','LI4 Approved','LI5 Implemented','LI6 Rejected');
create type public.priority_level as enum ('Baixa','Média','Alta','Crítica');
create type public.risk_level as enum ('Baixo','Médio','Alto');
create type public.mbi_status as enum ('Not Started','Pending','In Progress','Registered','Validated','Issue');
create type public.meeting_type as enum ('Brainstorm','Out of Doors','Follow Up','General');
create type public.meeting_status as enum ('Agendada','Concluída','Cancelada');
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

create sequence public.idea_code_sequence start 1;
create or replace function public.next_idea_code() returns text language sql as $$
  select 'CR-' || extract(year from current_date)::text || '-' || lpad(nextval('public.idea_code_sequence')::text, 4, '0');
$$;

create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default public.next_idea_code(),
  mbi_id text unique,
  title text not null,
  description text not null default '',
  category text not null,
  idea_type public.idea_type not null,
  status public.idea_status not null default 'Draft',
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
  priority public.priority_level not null default 'Média',
  risk public.risk_level not null default 'Médio',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
  origin text not null default 'Reunião',
  meeting_id uuid references public.meetings(id) on delete set null,
  idea_id uuid references public.ideas(id) on delete set null,
  squad_id uuid not null references public.squads(id) on delete restrict,
  owner_profile_id uuid references public.profiles(id) on delete set null,
  owner_name text not null,
  priority public.priority_level not null default 'Média',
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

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

grant execute on function public.can_export_reports() to authenticated;

-- New access model. Legacy program operators become read-only managers;
-- an administrator must explicitly grant any additional administrative access.
update public.profiles set role='MANAGER' where role::text in ('PRODUCTION_CONTROL','VIEWER');
update public.profiles set role='SQUAD_MEMBER' where role::text='SQUAD_LEADER';
alter table public.profiles alter column role set default 'MANAGER';
alter table public.profiles add constraint profiles_program_role check(role::text in ('ADMIN','SQUAD_MEMBER','MANAGER'));
alter table public.profiles add column username text;
alter table public.profiles add column program_function text;
create unique index profiles_username_unique on public.profiles(lower(username)) where username is not null;
alter table public.profiles add constraint profiles_username_format check(username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,59}$');
alter table public.profiles add constraint profiles_function_valid check(program_function is null or
  (role='ADMIN' and program_function='Key Person') or
  (role='MANAGER' and program_function='Gerência') or
  (role='SQUAD_MEMBER' and program_function in ('Scrum Master','Squad Member')));

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,name,email,role) values(new.id,coalesce(new.raw_user_meta_data->>'name',split_part(new.email,'@',1)),new.email,'MANAGER') on conflict(id) do nothing;
  return new;
end $$;
create or replace function public.can_manage_program() returns boolean language sql stable security definer set search_path=public as $$
  select coalesce(public.current_user_role()='ADMIN',false);
$$;
create or replace function public.can_export_reports() returns boolean language sql stable security definer set search_path=public as $$
  select coalesce(public.current_user_role()::text in ('ADMIN','MANAGER'),false);
$$;
create or replace function public.rbac_read_squad(target uuid) returns boolean language sql stable security definer set search_path=public as $$
  select coalesce(public.current_user_role()::text in ('ADMIN','MANAGER') or (public.current_user_role()='SQUAD_MEMBER' and public.is_squad_member(target)),false);
$$;
create or replace function public.rbac_write_squad(target uuid) returns boolean language sql stable security definer set search_path=public as $$
  select coalesce(public.can_manage_program() or (public.current_user_role()='SQUAD_MEMBER' and public.is_squad_member(target)),false);
$$;

-- Replace permissive legacy policies, rather than layering restrictions on top.
do $$ declare p record; t text; expression text; begin
  for p in select tablename,policyname from pg_policies where schemaname='public' and tablename=any(array[
    'departments','profiles','squads','squad_members','ideas','idea_status_history','idea_comments','idea_attachments',
    'saving_forecasts','saving_actuals','mbi_tracking','meetings','meeting_attendees','meeting_actions',
    'notifications','audit_logs','mce_configurations','mce_month_closures','mce_events','app_settings','import_jobs']) loop
    execute format('drop policy %I on public.%I',p.policyname,p.tablename);
  end loop;
  foreach t in array array['departments','profiles','squads','squad_members','ideas','idea_status_history','idea_comments','idea_attachments',
    'saving_forecasts','saving_actuals','mbi_tracking','meetings','meeting_attendees','meeting_actions','notifications','audit_logs',
    'mce_configurations','mce_month_closures','mce_events','app_settings','import_jobs'] loop
    execute format('create policy "ADMIN manages program" on public.%I for all to authenticated using (public.can_manage_program()) with check (public.can_manage_program())',t);
  end loop;
  foreach t in array array['squads','squad_members','ideas','meetings','meeting_actions'] loop
    expression:=case when t='squads' then 'public.rbac_read_squad(id)' else 'public.rbac_read_squad(squad_id)' end;
    execute format('create policy "Scoped program read" on public.%I for select to authenticated using (%s)',t,expression);
  end loop;
  foreach t in array array['ideas','meetings','meeting_actions'] loop
    execute format('create policy "Squad creates records" on public.%I for insert to authenticated with check (public.rbac_write_squad(squad_id))',t);
    execute format('create policy "Squad updates records" on public.%I for update to authenticated using (public.rbac_write_squad(squad_id)) with check (public.rbac_write_squad(squad_id))',t);
  end loop;
  foreach t in array array['idea_status_history','idea_comments','idea_attachments','saving_forecasts','saving_actuals','mbi_tracking','mce_configurations'] loop
    execute format('create policy "Scoped idea read" on public.%I for select to authenticated using (exists(select 1 from public.ideas i where i.id=idea_id and public.rbac_read_squad(i.squad_id)))',t);
  end loop;
end $$;
create policy "Read own profile" on public.profiles for select to authenticated using(id=auth.uid());
create policy "Read departments" on public.departments for select to authenticated using(public.current_user_role() is not null);
create policy "Read own notifications" on public.notifications for select to authenticated using(recipient_id=auth.uid() and public.current_user_role() is not null);
create policy "Update own notifications" on public.notifications for update to authenticated using(recipient_id=auth.uid() and public.current_user_role() is not null) with check(recipient_id=auth.uid());
create policy "Read scoped attendees" on public.meeting_attendees for select to authenticated using(exists(select 1 from public.meetings m where m.id=meeting_id and public.rbac_read_squad(m.squad_id)));
create policy "Write scoped attendees" on public.meeting_attendees for all to authenticated using(exists(select 1 from public.meetings m where m.id=meeting_id and public.rbac_write_squad(m.squad_id))) with check(exists(select 1 from public.meetings m where m.id=meeting_id and public.rbac_write_squad(m.squad_id)));
create policy "Read closure status" on public.mce_month_closures for select to authenticated using(public.current_user_role() is not null);
create policy "Read scoped MCE events" on public.mce_events for select to authenticated using(public.can_export_reports() or exists(select 1 from public.ideas i where i.id=idea_id and public.rbac_read_squad(i.squad_id)));
create policy "Add scoped history" on public.idea_status_history for insert to authenticated with check(changed_by=auth.uid() and exists(select 1 from public.ideas i where i.id=idea_id and public.rbac_write_squad(i.squad_id)));
create policy "Add scoped comments" on public.idea_comments for insert to authenticated with check(author_id=auth.uid() and exists(select 1 from public.ideas i where i.id=idea_id and public.rbac_write_squad(i.squad_id)));
create policy "Add scoped attachments" on public.idea_attachments for insert to authenticated with check(uploaded_by=auth.uid() and exists(select 1 from public.ideas i where i.id=idea_id and public.rbac_write_squad(i.squad_id)));
create policy "Update scoped attachments" on public.idea_attachments for update to authenticated using(exists(select 1 from public.ideas i where i.id=idea_id and public.rbac_write_squad(i.squad_id))) with check(exists(select 1 from public.ideas i where i.id=idea_id and public.rbac_write_squad(i.squad_id)));
create policy "Delete scoped attachments" on public.idea_attachments for delete to authenticated using(exists(select 1 from public.ideas i where i.id=idea_id and public.rbac_write_squad(i.squad_id)));

-- Financial approval cannot be changed through the regular idea update endpoint.
create or replace function public.guard_idea_financial_access() returns trigger language plpgsql set search_path=public as $$
begin
  if auth.uid() is not null and not public.can_manage_program() then
    if tg_op='INSERT' then
      if new.approved_saving<>0 or new.forecast_saving<>0 or new.actual_saving<>0 or new.status::text in ('Aprovadas (LI4)','Implementadas (LI5)') then raise exception 'Somente ADMIN pode aprovar ou validar savings.' using errcode='42501'; end if;
    elsif row(new.approved_saving,new.forecast_saving,new.actual_saving) is distinct from row(old.approved_saving,old.forecast_saving,old.actual_saving) or (new.status is distinct from old.status and (new.status::text in ('Aprovadas (LI4)','Implementadas (LI5)') or old.status::text in ('Aprovadas (LI4)','Implementadas (LI5)'))) then
      raise exception 'Somente ADMIN pode aprovar ou validar savings.' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
create trigger guard_idea_financial_access before insert or update on public.ideas for each row execute function public.guard_idea_financial_access();

-- Apply the same scope to object downloads; Storage is not protected by UI routes.
drop policy if exists "authenticated read idea evidence files" on storage.objects;
drop policy if exists "authorized upload idea evidence files" on storage.objects;
drop policy if exists "authorized delete idea evidence files" on storage.objects;
create policy "Read scoped evidence files" on storage.objects for select to authenticated using(bucket_id='idea-evidence' and exists(select 1 from public.ideas i where i.id::text=(storage.foldername(name))[2] and public.rbac_read_squad(i.squad_id)));
create policy "Upload scoped evidence files" on storage.objects for insert to authenticated with check(bucket_id='idea-evidence' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.ideas i where i.id::text=(storage.foldername(name))[2] and public.rbac_write_squad(i.squad_id)));
create policy "Delete scoped evidence files" on storage.objects for delete to authenticated using(bucket_id='idea-evidence' and exists(select 1 from public.ideas i where i.id::text=(storage.foldername(name))[2] and public.rbac_write_squad(i.squad_id)));

create or replace function public.part_volume_allowed(manage boolean default false) returns boolean language sql stable security invoker set search_path=public as $$
  select exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and (p.role='ADMIN' or (not manage and p.role='MANAGER')));
$$;

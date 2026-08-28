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
create policy "authorized add attachments" on public.idea_attachments for insert to authenticated with check (uploaded_by=auth.uid() and public.current_user_role()<>'VIEWER');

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

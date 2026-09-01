alter table public.idea_attachments
  add column attachment_kind text not null default 'general'
  check (attachment_kind in ('before', 'after', 'general'));

create index idea_attachments_idea_idx on public.idea_attachments(idea_id);
create unique index idea_attachments_evidence_kind_uidx
  on public.idea_attachments(idea_id, attachment_kind)
  where attachment_kind in ('before', 'after');

drop policy "authorized add attachments" on public.idea_attachments;

create policy "authorized add attachments"
on public.idea_attachments for insert to authenticated
with check (
  uploaded_by = (select auth.uid())
  and public.current_user_role() <> 'VIEWER'
  and exists (
    select 1 from public.ideas
    where ideas.id = idea_attachments.idea_id
      and (
        public.can_manage_program()
        or public.is_squad_member(ideas.squad_id)
        or ideas.owner_profile_id = (select auth.uid())
      )
  )
);

create policy "authorized update attachments"
on public.idea_attachments for update to authenticated
using (
  exists (
    select 1 from public.ideas
    where ideas.id = idea_attachments.idea_id
      and (
        public.can_manage_program()
        or public.is_squad_member(ideas.squad_id)
        or ideas.owner_profile_id = (select auth.uid())
      )
  )
)
with check (
  uploaded_by = (select auth.uid())
  and exists (
    select 1 from public.ideas
    where ideas.id = idea_attachments.idea_id
      and (
        public.can_manage_program()
        or public.is_squad_member(ideas.squad_id)
        or ideas.owner_profile_id = (select auth.uid())
      )
  )
);

create policy "authorized delete attachments"
on public.idea_attachments for delete to authenticated
using (
  exists (
    select 1 from public.ideas
    where ideas.id = idea_attachments.idea_id
      and (
        public.can_manage_program()
        or public.is_squad_member(ideas.squad_id)
        or ideas.owner_profile_id = (select auth.uid())
      )
  )
);

grant select, insert, update, delete on public.idea_attachments to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values('idea-evidence', 'idea-evidence', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict(id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "authenticated read idea evidence files"
on storage.objects for select to authenticated
using (bucket_id = 'idea-evidence');

create policy "authorized upload idea evidence files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'idea-evidence'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.ideas
    where ideas.id::text = (storage.foldername(name))[2]
      and (
        public.can_manage_program()
        or public.is_squad_member(ideas.squad_id)
        or ideas.owner_profile_id = (select auth.uid())
      )
  )
);

create policy "authorized delete idea evidence files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'idea-evidence'
  and exists (
    select 1 from public.ideas
    where ideas.id::text = (storage.foldername(name))[2]
      and (
        public.can_manage_program()
        or public.is_squad_member(ideas.squad_id)
        or ideas.owner_profile_id = (select auth.uid())
      )
  )
);

-- User mail settings: profile avatar + mailbox signature

alter table public.organization_members
  add column if not exists avatar_path text;

alter table public.mailboxes
  add column if not exists signature_html text,
  add column if not exists signature_text text;

comment on column public.organization_members.avatar_path is 'Storage path in profile-avatars bucket';
comment on column public.mailboxes.signature_html is 'HTML signature appended when composing new mail';
comment on column public.mailboxes.signature_text is 'Plain-text signature companion';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "users can read profile avatars" on storage.objects;
create policy "users can read profile avatars"
on storage.objects for select to authenticated, anon
using (bucket_id = 'profile-avatars');

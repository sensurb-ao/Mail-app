-- Soft delete (trash) with 30-day retention.
-- A trashed message keeps its original folder so it can be restored.

alter table public.emails
  add column if not exists deleted_at timestamptz,
  add column if not exists trashed_from_folder_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'emails_trashed_from_folder_fk'
  ) then
    alter table public.emails
      add constraint emails_trashed_from_folder_fk
      foreign key (trashed_from_folder_id)
      references public.email_folders(id)
      on delete set null;
  end if;
end
$$;

create index if not exists emails_mailbox_trash_idx
  on public.emails (mailbox_id, deleted_at)
  where deleted_at is not null;

-- Existing messages already sitting in "Lixo" get the full 30 days from now.
update public.emails email
set deleted_at = now()
from public.email_folders folder
where email.folder_id = folder.id
  and folder.kind = 'trash'
  and email.deleted_at is null;

-- Tombstones keep permanently deleted inbound messages from being imported
-- again by the Resend sync. Only the provider identifier is kept: no subject,
-- body, recipients or attachments.
create table if not exists public.mail_message_tombstones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  mailbox_id uuid not null references public.mailboxes(id) on delete cascade,
  provider_message_id text not null,
  deleted_at timestamptz not null default now()
);

create unique index if not exists mail_message_tombstones_unique_idx
  on public.mail_message_tombstones (mailbox_id, provider_message_id);

alter table public.mail_message_tombstones enable row level security;


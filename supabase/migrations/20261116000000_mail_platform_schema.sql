create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  personal_email text not null,
  role text not null check (role in ('admin', 'user')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id),
  unique (organization_id, id)
);

create unique index if not exists organization_members_email_unique
  on public.organization_members (organization_id, lower(personal_email));

create table if not exists public.organization_domains (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  domain text not null,
  provider_domain_id text not null,
  status text not null default 'pending' check (status in ('pending', 'verified', 'failed')),
  spf_status text not null default 'pending' check (spf_status in ('pending', 'verified', 'failed')),
  dkim_status text not null default 'pending' check (dkim_status in ('pending', 'verified', 'failed')),
  mx_status text not null default 'pending' check (mx_status in ('pending', 'verified', 'failed')),
  dns_records jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);

create unique index if not exists organization_domains_name_unique
  on public.organization_domains (organization_id, lower(domain));

create unique index if not exists organization_domains_provider_id_unique
  on public.organization_domains (provider_domain_id);

create table if not exists public.mailboxes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  domain_id uuid not null,
  local_part text not null,
  email text not null,
  display_name text not null,
  status text not null default 'active' check (status in ('active', 'suspended')),
  assigned_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, domain_id)
    references public.organization_domains(organization_id, id) on delete restrict
);

create unique index if not exists mailboxes_email_unique
  on public.mailboxes (organization_id, lower(email));

create unique index if not exists mailboxes_user_assignment_unique
  on public.mailboxes (organization_id, assigned_user_id)
  where assigned_user_id is not null;

create index if not exists mailboxes_domain_idx
  on public.mailboxes (organization_id, domain_id);

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  mailbox_id uuid,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  personal_email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  role text not null check (role in ('admin', 'user')),
  created_at timestamptz not null default now(),
  foreign key (organization_id, mailbox_id)
    references public.mailboxes(organization_id, id) on delete restrict
);

create index if not exists invitations_pending_lookup_idx
  on public.invitations (organization_id, lower(personal_email), expires_at)
  where accepted_at is null and revoked_at is null;

create table if not exists public.email_folders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  mailbox_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('inbox', 'starred', 'sent', 'drafts', 'archive', 'spam', 'trash', 'custom')),
  created_at timestamptz not null default now(),
  unique (mailbox_id, kind),
  unique (mailbox_id, name),
  unique (organization_id, mailbox_id, id),
  foreign key (organization_id, mailbox_id)
    references public.mailboxes(organization_id, id) on delete cascade
);

create table if not exists public.email_threads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  mailbox_id uuid not null,
  subject text not null default '',
  latest_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (organization_id, mailbox_id, id),
  foreign key (organization_id, mailbox_id)
    references public.mailboxes(organization_id, id) on delete cascade
);

create table if not exists public.emails (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  mailbox_id uuid not null,
  thread_id uuid,
  folder_id uuid not null,
  direction text not null check (direction in ('incoming', 'outgoing')),
  sender_email text not null,
  recipients text[] not null default '{}',
  cc text[] not null default '{}',
  bcc text[] not null default '{}',
  subject text not null default '',
  body_text text not null default '',
  body_html text not null default '',
  status text not null check (status in ('received', 'draft', 'queued', 'sent', 'delivered', 'bounced', 'failed')),
  provider_message_id text,
  is_read boolean not null default false,
  is_starred boolean not null default false,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (organization_id, mailbox_id)
    references public.mailboxes(organization_id, id) on delete cascade,
  foreign key (organization_id, mailbox_id, thread_id)
    references public.email_threads(organization_id, mailbox_id, id) on delete restrict,
  foreign key (organization_id, mailbox_id, folder_id)
    references public.email_folders(organization_id, mailbox_id, id) on delete restrict,
  unique (mailbox_id, id),
  unique (organization_id, mailbox_id, id)
);

create unique index if not exists emails_provider_message_unique
  on public.emails (mailbox_id, provider_message_id)
  where provider_message_id is not null;

create index if not exists emails_mailbox_folder_created_idx
  on public.emails (mailbox_id, folder_id, created_at desc);

create index if not exists emails_organization_direction_idx
  on public.emails (organization_id, direction);

create table if not exists public.email_attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  mailbox_id uuid not null,
  email_id uuid not null,
  storage_path text not null unique,
  file_name text not null,
  content_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now(),
  foreign key (organization_id, mailbox_id, email_id)
    references public.emails(organization_id, mailbox_id, id) on delete cascade
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_organization_created_idx
  on public.audit_logs (organization_id, created_at desc);

create or replace function public.create_default_mail_folders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.email_folders (organization_id, mailbox_id, name, kind)
  values
    (new.organization_id, new.id, 'Inbox', 'inbox'),
    (new.organization_id, new.id, 'Starred', 'starred'),
    (new.organization_id, new.id, 'Sent', 'sent'),
    (new.organization_id, new.id, 'Drafts', 'drafts'),
    (new.organization_id, new.id, 'Archive', 'archive'),
    (new.organization_id, new.id, 'Spam', 'spam'),
    (new.organization_id, new.id, 'Trash', 'trash')
  on conflict (mailbox_id, kind) do nothing;
  return new;
end;
$$;

drop trigger if exists create_default_mail_folders on public.mailboxes;
create trigger create_default_mail_folders
after insert on public.mailboxes
for each row execute function public.create_default_mail_folders();

insert into public.email_folders (organization_id, mailbox_id, name, kind)
select mailbox.organization_id, mailbox.id, folder.name, folder.kind
from public.mailboxes mailbox
cross join (values
  ('Inbox', 'inbox'),
  ('Starred', 'starred'),
  ('Sent', 'sent'),
  ('Drafts', 'drafts'),
  ('Archive', 'archive'),
  ('Spam', 'spam'),
  ('Trash', 'trash')
) as folder(name, kind)
on conflict (mailbox_id, kind) do nothing;

insert into storage.buckets (id, name, public, file_size_limit)
values ('mail-attachments', 'mail-attachments', false, 26214400)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit;

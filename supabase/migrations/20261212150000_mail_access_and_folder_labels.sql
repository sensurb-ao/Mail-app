-- Mailboxes belong to the member they are assigned to, regardless of role.
-- Organization admins may also hold a mailbox without gaining access to
-- message content through the administration area.

create or replace function public.can_access_user_mailbox(target_mailbox_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.mailboxes mailbox
    join public.organization_members member
      on member.organization_id = mailbox.organization_id
    where mailbox.id = target_mailbox_id
      and mailbox.assigned_user_id = auth.uid()
      and mailbox.status = 'active'
      and member.user_id = auth.uid()
      and member.status = 'active'
  );
$$;

create or replace function public.can_access_mail_attachment_path(object_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.mailboxes mailbox
    join public.organization_members member
      on member.organization_id = mailbox.organization_id
    where mailbox.id::text = (storage.foldername(object_path))[2]
      and mailbox.organization_id::text = (storage.foldername(object_path))[1]
      and mailbox.assigned_user_id = auth.uid()
      and mailbox.status = 'active'
      and member.user_id = auth.uid()
      and member.status = 'active'
  );
$$;

revoke all on function public.can_access_user_mailbox(uuid) from public;
revoke all on function public.can_access_mail_attachment_path(text) from public;
grant execute on function public.can_access_user_mailbox(uuid) to authenticated;
grant execute on function public.can_access_mail_attachment_path(text) to authenticated;

-- Portuguese folder names for every existing and future mailbox.

create or replace function public.create_default_mail_folders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.email_folders (organization_id, mailbox_id, name, kind)
  values
    (new.organization_id, new.id, 'Entrada', 'inbox'),
    (new.organization_id, new.id, 'Com estrela', 'starred'),
    (new.organization_id, new.id, 'Enviados', 'sent'),
    (new.organization_id, new.id, 'Rascunhos', 'drafts'),
    (new.organization_id, new.id, 'Arquivo', 'archive'),
    (new.organization_id, new.id, 'Spam', 'spam'),
    (new.organization_id, new.id, 'Lixo', 'trash')
  on conflict (mailbox_id, kind) do nothing;
  return new;
end;
$$;

update public.email_folders folder
set name = labels.name
from (values
  ('inbox', 'Entrada'),
  ('starred', 'Com estrela'),
  ('sent', 'Enviados'),
  ('drafts', 'Rascunhos'),
  ('archive', 'Arquivo'),
  ('spam', 'Spam'),
  ('trash', 'Lixo')
) as labels(kind, name)
where folder.kind = labels.kind
  and folder.name <> labels.name;

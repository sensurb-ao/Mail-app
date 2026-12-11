create or replace function public.is_active_organization_member(target_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members member
    where member.organization_id = target_organization_id
      and member.user_id = auth.uid()
      and member.status = 'active'
  );
$$;

create or replace function public.is_organization_admin(target_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members member
    where member.organization_id = target_organization_id
      and member.user_id = auth.uid()
      and member.status = 'active'
      and member.role = 'admin'
  );
$$;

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
      and member.role = 'user'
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
      and member.role = 'user'
  );
$$;

revoke all on function public.is_active_organization_member(uuid) from public;
revoke all on function public.is_organization_admin(uuid) from public;
revoke all on function public.can_access_user_mailbox(uuid) from public;
revoke all on function public.can_access_mail_attachment_path(text) from public;
grant execute on function public.is_active_organization_member(uuid) to authenticated;
grant execute on function public.is_organization_admin(uuid) to authenticated;
grant execute on function public.can_access_user_mailbox(uuid) to authenticated;
grant execute on function public.can_access_mail_attachment_path(text) to authenticated;

do $$
declare
  table_name text;
  policy_name text;
begin
  foreach table_name in array array[
    'organizations',
    'organization_members',
    'organization_domains',
    'mailboxes',
    'invitations',
    'email_folders',
    'email_threads',
    'emails',
    'email_attachments',
    'audit_logs'
  ] loop
    if to_regclass(format('public.%I', table_name)) is null then
      raise exception 'Required mail platform table public.% is missing', table_name;
    end if;

    for policy_name in
      select pol.polname
      from pg_policy pol
      join pg_class relation on relation.oid = pol.polrelid
      join pg_namespace namespace on namespace.oid = relation.relnamespace
      where namespace.nspname = 'public'
        and relation.relname = table_name
    loop
      execute format('drop policy %I on public.%I', policy_name, table_name);
    end loop;

    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end;
$$;

create policy "organization members can read their organization"
on public.organizations for select to authenticated
using (public.is_active_organization_member(id));

create policy "organization admins can read membership metadata"
on public.organization_members for select to authenticated
using (
  user_id = auth.uid()
  or public.is_organization_admin(organization_id)
);

create policy "organization admins can read domains"
on public.organization_domains for select to authenticated
using (public.is_organization_admin(organization_id));

create policy "organization members can read mailbox metadata"
on public.mailboxes for select to authenticated
using (
  public.is_organization_admin(organization_id)
  or public.can_access_user_mailbox(id)
);

create policy "organization admins can read invitations"
on public.invitations for select to authenticated
using (public.is_organization_admin(organization_id));

create policy "users can manage folders in their own mailbox"
on public.email_folders for all to authenticated
using (public.can_access_user_mailbox(mailbox_id))
with check (public.can_access_user_mailbox(mailbox_id));

create policy "users can read threads in their own mailbox"
on public.email_threads for select to authenticated
using (public.can_access_user_mailbox(mailbox_id));

create policy "users can read messages in their own mailbox"
on public.emails for select to authenticated
using (public.can_access_user_mailbox(mailbox_id));

create policy "users can update messages in their own mailbox"
on public.emails for update to authenticated
using (public.can_access_user_mailbox(mailbox_id))
with check (public.can_access_user_mailbox(mailbox_id));

create policy "users can read attachments in their own mailbox"
on public.email_attachments for select to authenticated
using (public.can_access_user_mailbox(mailbox_id));

create policy "organization admins can read activity metadata"
on public.audit_logs for select to authenticated
using (public.is_organization_admin(organization_id));

create policy "users can read their own mail attachment objects"
on storage.objects for select to authenticated
using (
  bucket_id = 'mail-attachments'
  and public.can_access_mail_attachment_path(name)
);

drop policy if exists "mail attachments are restricted to assigned mailboxes"
on storage.objects;
create policy "mail attachments are restricted to assigned mailboxes"
on storage.objects as restrictive for select to authenticated
using (
  bucket_id <> 'mail-attachments'
  or public.can_access_mail_attachment_path(name)
);

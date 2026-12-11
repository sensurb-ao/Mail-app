-- All organizations share the platform sending domain configured in Resend,
-- so the same provider domain may be linked to several organizations.
drop index if exists public.organization_domains_provider_id_unique;

create unique index if not exists organization_domains_org_provider_id_unique
  on public.organization_domains (organization_id, provider_domain_id);

-- With a shared domain, an address must be unique across the whole platform,
-- otherwise inbound mail would be delivered to more than one organization.
create unique index if not exists mailboxes_email_global_unique
  on public.mailboxes (lower(email));

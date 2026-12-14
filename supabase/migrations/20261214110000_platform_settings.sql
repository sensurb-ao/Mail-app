-- Platform-level settings managed by super admins (no code changes required).
create table if not exists public.platform_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.platform_settings enable row level security;

-- No RLS policies: only service-role/admin client access from server routes.

insert into public.platform_settings (key, value)
select 'default_email_domain', lower(trim(current_setting('app.settings.default_email_domain', true)))
where false; -- no-op placeholder; value is seeded by app when env is present.

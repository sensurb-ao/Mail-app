import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"

const DEFAULT_DOMAIN_KEY = "default_email_domain"

function normalizeDomain(value: unknown) {
  if (typeof value !== "string") return null
  const domain = value.trim().toLowerCase().replace(/^@/, "")
  if (!domain || domain.length > 253 || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return null
  return domain
}

export async function getPlatformDefaultDomain() {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", DEFAULT_DOMAIN_KEY)
    .maybeSingle()

  if (!error) {
    const configured = normalizeDomain(data?.value)
    if (configured) return configured
  }

  return normalizeDomain(process.env.RESEND_EMAIL_DOMAIN)
}

export async function setPlatformDefaultDomain(domain: string, actorUserId: string) {
  const normalized = normalizeDomain(domain)
  if (!normalized) return { ok: false as const, error: "Indique um domínio válido." }

  const admin = createAdminClient()
  const { error } = await admin
    .from("platform_settings")
    .upsert(
      { key: DEFAULT_DOMAIN_KEY, value: normalized, updated_at: new Date().toISOString(), updated_by: actorUserId },
      { onConflict: "key" },
    )

  if (error) return { ok: false as const, error: "Não foi possível guardar o domínio predefinido." }
  return { ok: true as const, domain: normalized }
}

export { normalizeDomain }

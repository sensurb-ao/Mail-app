import "server-only"

import { Resend } from "resend"
import { createAdminClient } from "@/lib/supabase/admin"

type DnsRecord = { record?: string; type?: string; status?: string; name?: string; value?: string }
type VerificationState = "verified" | "failed" | "pending"

export type OrganizationDomain = {
  id: string
  domain: string
  status: VerificationState
  spf_status: VerificationState
  dkim_status: VerificationState
  mx_status: VerificationState
}

export type OrganizationDomainResult =
  | { ok: true; domain: OrganizationDomain }
  | { ok: false; error: string; status: number }

const DOMAIN_COLUMNS = "id,domain,provider_domain_id,status,spf_status,dkim_status,mx_status"

function toState(value: unknown): VerificationState {
  const state = typeof value === "string" ? value.toLowerCase() : ""
  return state === "verified" ? "verified" : state === "failed" ? "failed" : "pending"
}

function recordState(records: DnsRecord[], predicate: (record: DnsRecord) => boolean) {
  return toState(records.find(predicate)?.status)
}

export function getPlatformDomainName() {
  return process.env.RESEND_EMAIL_DOMAIN?.trim().toLowerCase() || null
}

function isReady(row: { status: string; mx_status: string }) {
  return row.status === "verified" && row.mx_status === "verified"
}

/**
 * Every organization sends and receives on the platform domain configured in
 * RESEND_EMAIL_DOMAIN. The domain is verified once in the Resend account, so
 * administrators never add domains or manage DNS themselves.
 */
export async function ensureOrganizationDomain(organizationId: string, options: { refresh?: boolean } = {}): Promise<OrganizationDomainResult> {
  const name = getPlatformDomainName()
  if (!name || !process.env.RESEND_API_KEY) return { ok: false, error: "O domínio de e-mail da plataforma não está configurado.", status: 503 }

  const admin = createAdminClient()
  const { data: existing, error: existingError } = await admin
    .from("organization_domains")
    .select(DOMAIN_COLUMNS)
    .eq("organization_id", organizationId)
    .ilike("domain", name)
    .maybeSingle()
  if (existingError) return { ok: false, error: "Não foi possível carregar o domínio da organização.", status: 500 }
  if (existing && isReady(existing) && !options.refresh) return { ok: true, domain: existing as OrganizationDomain }

  const resend = new Resend(process.env.RESEND_API_KEY)
  const listed = await resend.domains.list()
  if (listed.error || !listed.data) return { ok: false, error: "Não foi possível consultar os domínios no Resend.", status: 502 }
  const candidates = listed.data.data.filter((domain) => domain.name.toLowerCase() === name)
  const match = candidates.find((domain) => domain.status === "verified") ?? candidates[0]
  if (!match) return { ok: false, error: `O domínio ${name} não existe na conta Resend configurada.`, status: 503 }

  const detail = await resend.domains.get(match.id)
  if (detail.error || !detail.data) return { ok: false, error: "Não foi possível obter o estado do domínio no Resend.", status: 502 }
  const provider = detail.data as typeof detail.data & { records?: DnsRecord[] }
  const records = provider.records ?? []
  const values = {
    domain: name,
    provider_domain_id: match.id,
    status: toState(provider.status),
    dns_records: records,
    spf_status: recordState(records, (record) => /spf/i.test(`${record.record ?? ""} ${record.name ?? ""} ${record.value ?? ""}`)),
    dkim_status: recordState(records, (record) => /dkim/i.test(`${record.record ?? ""} ${record.name ?? ""} ${record.value ?? ""}`)),
    mx_status: recordState(records, (record) => (record.type ?? "").toUpperCase() === "MX"),
  }

  const saved = existing
    ? await admin.from("organization_domains").update(values).eq("id", existing.id).eq("organization_id", organizationId).select(DOMAIN_COLUMNS).single()
    : await admin.from("organization_domains").insert({ organization_id: organizationId, ...values }).select(DOMAIN_COLUMNS).single()
  if (saved.error || !saved.data) {
    const conflict = saved.error?.code === "23505"
    return {
      ok: false,
      error: conflict
        ? "O domínio da plataforma já está ligado a outra organização. Aplique a migração 20261211150000_shared_platform_domain.sql no Supabase."
        : "Não foi possível guardar o domínio da organização.",
      status: conflict ? 409 : 500,
    }
  }
  return { ok: true, domain: saved.data as OrganizationDomain }
}

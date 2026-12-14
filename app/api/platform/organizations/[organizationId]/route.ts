import { NextResponse } from "next/server"
import { Resend } from "resend"
import { getPlatformAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { normalizeDomain } from "@/lib/platform-settings"

type DnsRecord = { record?: string; type?: string; status?: string; name?: string; value?: string }
type State = "verified" | "failed" | "pending"
const toState = (v: unknown): State => (v === "verified" ? "verified" : v === "failed" ? "failed" : "pending")
const recordState = (records: DnsRecord[], pred: (r: DnsRecord) => boolean) => toState(records.find(pred)?.status)
const cols = "id,domain,provider_domain_id,status,spf_status,dkim_status,mx_status"

export async function DELETE(_request: Request, { params }: { params: Promise<{ organizationId: string }> }) {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })
  const { organizationId } = await params
  const admin = createAdminClient()

  const { data: members } = await admin
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId)

  const { error } = await admin.from("organizations").delete().eq("id", organizationId)
  if (error) return NextResponse.json({ error: "Não foi possível remover a organização." }, { status: 500 })

  // Remove auth users that no longer belong to any organization (best-effort).
  for (const member of members ?? []) {
    const userId = (member as { user_id?: string }).user_id
    if (!userId) continue
    const { data: remaining } = await admin.from("organization_members").select("id").eq("user_id", userId).limit(1)
    const { data: platformAdmin } = await admin.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle()
    if (!remaining?.length && !platformAdmin) {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined)
    }
  }

  return NextResponse.json({ ok: true })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ organizationId: string }> }) {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "RESEND_API_KEY não está configurada." }, { status: 503 })
  const { organizationId } = await params
  const body = await request.json().catch(() => null)
  const name = normalizeDomain(body?.domain)
  if (!name) return NextResponse.json({ error: "Indique um domínio válido." }, { status: 400 })

  const admin = createAdminClient()
  const { data: org } = await admin.from("organizations").select("id").eq("id", organizationId).maybeSingle()
  if (!org) return NextResponse.json({ error: "Organização não encontrada." }, { status: 404 })

  const resend = new Resend(process.env.RESEND_API_KEY)
  const listed = await resend.domains.list()
  if (listed.error || !listed.data) return NextResponse.json({ error: "Não foi possível consultar os domínios no Resend." }, { status: 502 })
  const candidates = listed.data.data.filter((d) => d.name.toLowerCase() === name)
  const match = candidates.find((d) => d.status === "verified") ?? candidates[0]
  if (!match) return NextResponse.json({ error: `O domínio ${name} não existe na conta Resend.` }, { status: 404 })
  const detail = await resend.domains.get(match.id)
  if (detail.error || !detail.data) return NextResponse.json({ error: "Não foi possível obter o estado do domínio no Resend." }, { status: 502 })
  const provider = detail.data as typeof detail.data & { records?: DnsRecord[] }
  const records = provider.records ?? []
  const values = {
    domain: name,
    provider_domain_id: match.id,
    status: toState(provider.status),
    dns_records: records,
    spf_status: recordState(records, (r) => /spf/i.test(`${r.record ?? ""} ${r.name ?? ""} ${r.value ?? ""}`)),
    dkim_status: recordState(records, (r) => /dkim/i.test(`${r.record ?? ""} ${r.name ?? ""} ${r.value ?? ""}`)),
    mx_status: recordState(records, (r) => (r.type ?? "").toUpperCase() === "MX"),
  }

  const { data: existing } = await admin.from("organization_domains").select(cols).eq("organization_id", organizationId).ilike("domain", name).maybeSingle()
  const saved = existing
    ? await admin.from("organization_domains").update(values).eq("id", existing.id).eq("organization_id", organizationId).select(cols).single()
    : await admin.from("organization_domains").insert({ organization_id: organizationId, ...values }).select(cols).single()
  if (saved.error || !saved.data) return NextResponse.json({ error: "Não foi possível guardar o domínio da organização." }, { status: 500 })

  // Migrate mailboxes to the selected domain when safe.
  const { data: mailboxes, error: mbError } = await admin.from("mailboxes").select("id,local_part,domain_id,email").eq("organization_id", organizationId)
  if (mbError) return NextResponse.json({ error: "Domínio atribuído, mas não foi possível verificar os endereços existentes." }, { status: 500 })
  for (const mailbox of mailboxes ?? []) {
    if (mailbox.domain_id === saved.data.id) continue
    const email = `${String(mailbox.local_part).toLowerCase()}@${name}`
    const { data: conflict } = await admin.from("mailboxes").select("id").eq("email", email).neq("id", mailbox.id).limit(1).maybeSingle()
    if (conflict) return NextResponse.json({ error: `Domínio atribuído, mas o endereço ${email} já existe noutra organização. Resolva conflitos antes de migrar endereços.` }, { status: 409 })
    const { error: upErr } = await admin.from("mailboxes").update({ domain_id: saved.data.id, email }).eq("id", mailbox.id).eq("organization_id", organizationId)
    if (upErr) return NextResponse.json({ error: `Domínio atribuído, mas falhou a migração do endereço ${email}.` }, { status: 500 })
  }

  // Remove stale domain rows for this org (old domains no longer used).
  const { data: used } = await admin.from("mailboxes").select("domain_id").eq("organization_id", organizationId)
  const usedIds = new Set((used ?? []).map((r: { domain_id: string }) => r.domain_id).filter(Boolean))
  usedIds.add(saved.data.id)
  const { data: allDomains } = await admin.from("organization_domains").select("id").eq("organization_id", organizationId)
  for (const row of allDomains ?? []) {
    if (!usedIds.has(row.id)) await admin.from("organization_domains").delete().eq("id", row.id).eq("organization_id", organizationId)
  }

  return NextResponse.json({ ok: true, domain: saved.data })
}

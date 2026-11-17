import { NextResponse } from "next/server"
import { Resend } from "resend"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

export async function POST(_request: Request, { params }: { params: Promise<{ domainId: string }> }) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { domainId } = await params
  const admin = createAdminClient()
  const { data: existing } = await admin.from("organization_domains").select("id,domain,provider_domain_id").eq("id", domainId).eq("organization_id", context.organizationId).maybeSingle()
  if (!existing) return NextResponse.json({ error: "Domain not found." }, { status: 404 })
  if (!existing.provider_domain_id || !process.env.RESEND_API_KEY) return NextResponse.json({ error: "Resend domain configuration is unavailable." }, { status: 503 })

  const resend = new Resend(process.env.RESEND_API_KEY)
  const verify = await resend.domains.verify(existing.provider_domain_id)
  const current = await resend.domains.get(existing.provider_domain_id)
  if (current.error || !current.data) return NextResponse.json({ error: "Could not retrieve current DNS verification status." }, { status: 502 })
  type DnsRecord = { record?: string; type?: string; status?: string; name?: string; value?: string }
  const provider = current.data as typeof current.data & { records?: DnsRecord[]; status?: string }
  const records = provider.records ?? []
  const recordState = (predicate: (record: DnsRecord) => boolean) => {
    const record = records.find(predicate)
    const state = record?.status?.toLowerCase()
    return state === "verified" ? "verified" : state === "failed" ? "failed" : "pending"
  }
  const domainName = existing.domain.toLowerCase()
  const overall = provider.status === "verified" ? "verified" : provider.status === "failed" ? "failed" : "pending"
  const dns = await admin.from("organization_domains").update({
    status: overall,
    dns_records: records,
    spf_status: recordState((record) => /spf/i.test(`${record.record ?? ""} ${record.name ?? ""} ${record.value ?? ""}`)),
    dkim_status: recordState((record) => /dkim/i.test(`${record.record ?? ""} ${record.name ?? ""} ${record.value ?? ""}`)),
    mx_status: recordState((record) => (record.type ?? "").toUpperCase() === "MX" && (/inbound-smtp|amazonaws/i.test(record.value ?? "") || record.name?.toLowerCase().replace(/\\.$/, "") === domainName)),
  }).eq("id", domainId).eq("organization_id", context.organizationId).select("id,domain,status,spf_status,dkim_status,mx_status,dns_records").single()
  if (dns.error) return NextResponse.json({ error: "Provider status was retrieved but could not be saved." }, { status: 500 })
  await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "domain.verification_checked", resource_type: "organization_domain", resource_id: domainId, metadata: { verification_requested: !verify.error } })
  return NextResponse.json({ domain: dns.data })
}

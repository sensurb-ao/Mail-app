import { NextResponse } from "next/server"
import { Resend } from "resend"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

function domainStatus(value: unknown) {
  return value === "verified" ? "verified" : value === "failed" ? "failed" : "pending"
}

export async function GET() {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { data, error } = await context.supabase.from("organization_domains").select("id,domain,status,spf_status,dkim_status,mx_status,dns_records,created_at").eq("organization_id", context.organizationId).order("created_at", { ascending: false })
  if (error) return NextResponse.json({ error: "Could not load domains." }, { status: 500 })
  return NextResponse.json({ domains: data })
}

export async function POST(request: Request) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const body = await request.json().catch(() => null)
  const domain = typeof body?.domain === "string" ? body.domain.trim().toLowerCase() : ""
  if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) return NextResponse.json({ error: "Enter a valid domain name." }, { status: 400 })
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "Resend is not configured for this project." }, { status: 503 })
  const resend = new Resend(process.env.RESEND_API_KEY)
  const created = await resend.domains.create({ name: domain, region: "us-east-1", capabilities: { sending: "enabled", receiving: "enabled" } })
  if (created.error || !created.data) return NextResponse.json({ error: created.error?.message ?? "Resend could not add this domain." }, { status: 502 })

  const provider = created.data as typeof created.data & { records?: unknown[]; status?: string }
  const records = provider.records ?? []
  const admin = createAdminClient()
  const { data, error } = await admin.from("organization_domains").insert({ organization_id: context.organizationId, domain, provider_domain_id: provider.id, status: domainStatus(provider.status), dns_records: records }).select("id,domain,status,spf_status,dkim_status,mx_status,dns_records,created_at").single()
  if (error) return NextResponse.json({ error: "The provider accepted the domain, but it could not be saved to this organization. Contact support before retrying." }, { status: 409 })
  await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "domain.added", resource_type: "organization_domain", resource_id: data.id })
  return NextResponse.json({ domain: data }, { status: 201 })
}

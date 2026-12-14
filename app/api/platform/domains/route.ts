import { NextResponse } from "next/server"
import { Resend } from "resend"
import { getPlatformAdminContext } from "@/lib/server-auth"
import { getPlatformDefaultDomain, normalizeDomain, setPlatformDefaultDomain } from "@/lib/platform-settings"

type DomainRow = {
  id: string
  name: string
  status: string
  region: string
  created_at: string
  records: Array<{ record: string; type: string; name: string; value: string; status?: string; priority?: number }>
}

function mapDomain(domain: any): DomainRow {
  return {
    id: domain.id,
    name: String(domain.name || "").toLowerCase(),
    status: String(domain.status || "unknown"),
    region: String(domain.region || ""),
    created_at: String(domain.created_at || domain.createdAt || ""),
    records: Array.isArray(domain.records) ? domain.records.map((record: any) => ({
      record: String(record.record || ""),
      type: String(record.type || ""),
      name: String(record.name || ""),
      value: String(record.value || ""),
      status: record.status ? String(record.status) : undefined,
      priority: typeof record.priority === "number" ? record.priority : undefined,
    })) : [],
  }
}

export async function GET() {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "RESEND_API_KEY não está configurada.", defaultDomain: await getPlatformDefaultDomain(), domains: [] }, { status: 503 })

  const resend = new Resend(process.env.RESEND_API_KEY)
  const listed = await resend.domains.list()
  if (listed.error || !listed.data) return NextResponse.json({ error: "Não foi possível carregar os domínios no Resend." }, { status: 502 })

  const details = await Promise.all(listed.data.data.map(async (item) => {
    const detail = await resend.domains.get(item.id)
    return detail.data ? mapDomain(detail.data) : mapDomain(item)
  }))

  return NextResponse.json({
    defaultDomain: await getPlatformDefaultDomain(),
    domains: details.sort((a, b) => a.name.localeCompare(b.name)),
  }, { headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: Request) {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "RESEND_API_KEY não está configurada." }, { status: 503 })

  const body = await request.json().catch(() => null)
  const action = body?.action
  const domain = normalizeDomain(body?.domain)
  if (!domain) return NextResponse.json({ error: "Indique um domínio válido." }, { status: 400 })

  const resend = new Resend(process.env.RESEND_API_KEY)

  if (action === "add") {
    const created = await resend.domains.create({ name: domain, region: body?.region === "eu-west-1" ? "eu-west-1" : "us-east-1" })
    if (created.error || !created.data) return NextResponse.json({ error: created.error?.message || "Não foi possível adicionar o domínio no Resend." }, { status: 502 })
    if (body?.setDefault) await setPlatformDefaultDomain(domain, context.user.id)
    return NextResponse.json({ ok: true, domain: mapDomain(created.data) }, { status: 201 })
  }

  if (action === "verify") {
    const listed = await resend.domains.list()
    const match = listed.data?.data.find((item) => item.name.toLowerCase() === domain)
    if (!match) return NextResponse.json({ error: "Domínio não encontrado na conta Resend." }, { status: 404 })
    const verified = await resend.domains.verify(match.id)
    if (verified.error) return NextResponse.json({ error: verified.error.message || "Não foi possível verificar o domínio." }, { status: 502 })
    const detail = await resend.domains.get(match.id)
    return NextResponse.json({ ok: true, domain: detail.data ? mapDomain(detail.data) : null })
  }

  if (action === "set-default") {
    const result = await setPlatformDefaultDomain(domain, context.user.id)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true, defaultDomain: result.domain })
  }

  return NextResponse.json({ error: "Acção não suportada." }, { status: 400 })
}

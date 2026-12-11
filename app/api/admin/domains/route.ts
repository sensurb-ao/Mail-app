import { NextResponse } from "next/server"
import { getAdminContext } from "@/lib/server-auth"
import { ensureOrganizationDomain } from "@/lib/organization-domain"

export async function POST() {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const domain = await ensureOrganizationDomain(context.organizationId, { refresh: true })
  if (!domain.ok) return NextResponse.json({ error: domain.error }, { status: domain.status })
  return NextResponse.json({ domain: domain.domain })
}

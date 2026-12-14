import { NextResponse } from "next/server"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

export async function POST(request: Request) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const body = await request.json().catch(() => null)
  const name = typeof body?.name === "string" ? body.name.trim() : ""
  if (name.length < 2 || name.length > 120) return NextResponse.json({ error: "O nome da organização deve ter entre 2 e 120 caracteres." }, { status: 400 })
  const admin = createAdminClient()
  const { error } = await admin.from("organizations").update({ name }).eq("id", context.organizationId)
  if (error) return NextResponse.json({ error: "Não foi possível actualizar as definições da organização." }, { status: 500 })
  await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "organization.updated", resource_type: "organization", resource_id: context.organizationId, metadata: { name } })
  return NextResponse.json({ ok: true })
}

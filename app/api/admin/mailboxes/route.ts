import { NextResponse } from "next/server"
import { getAdminContext } from "@/lib/server-auth"
import { createMailbox, normalizeLocalPart } from "@/lib/mailboxes"

export async function GET() {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { data, error } = await context.supabase.from("mailboxes").select("id,email,display_name,status,assigned_user_id,created_at").eq("organization_id", context.organizationId).order("created_at", { ascending: false })
  if (error) return NextResponse.json({ error: "Não foi possível carregar os endereços." }, { status: 500 })
  return NextResponse.json({ mailboxes: data })
}

export async function POST(request: Request) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const body = await request.json().catch(() => null)
  const result = await createMailbox({
    organizationId: context.organizationId,
    actorUserId: context.user.id,
    localPart: normalizeLocalPart(body?.localPart),
    displayName: typeof body?.displayName === "string" ? body.displayName.trim() : "",
  })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ mailbox: result.mailbox }, { status: 201 })
}

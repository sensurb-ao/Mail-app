import { NextResponse } from "next/server"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

export async function GET() {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { data, error } = await context.supabase.from("mailboxes").select("id,email,display_name,status,assigned_user_id,created_at,organization_domains(domain)").eq("organization_id", context.organizationId).order("created_at", { ascending: false })
  if (error) return NextResponse.json({ error: "Could not load mailboxes." }, { status: 500 })
  return NextResponse.json({ mailboxes: data })
}

export async function POST(request: Request) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const body = await request.json().catch(() => null)
  const localPart = typeof body?.localPart === "string" ? body.localPart.trim().toLowerCase() : ""
  const displayName = typeof body?.displayName === "string" ? body.displayName.trim() : ""
  const domainId = typeof body?.domainId === "string" ? body.domainId : ""
  if (!/^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/.test(localPart) || !displayName || displayName.length > 120 || !domainId) return NextResponse.json({ error: "Provide a valid mailbox name, display name, and domain." }, { status: 400 })
  const admin = createAdminClient()
  const { data: domain } = await admin.from("organization_domains").select("id,domain,status").eq("id", domainId).eq("organization_id", context.organizationId).maybeSingle()
  if (!domain || domain.status !== "verified") return NextResponse.json({ error: "Choose a verified domain before creating mailboxes." }, { status: 400 })
  const email = `${localPart}@${domain.domain}`
  const { data, error } = await admin.from("mailboxes").insert({ organization_id: context.organizationId, domain_id: domain.id, local_part: localPart, email, display_name: displayName }).select("id,email,display_name,status,assigned_user_id,created_at").single()
  if (error) return NextResponse.json({ error: error.code === "23505" ? "This email address already exists." : "Could not create mailbox." }, { status: error.code === "23505" ? 409 : 500 })
  await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "mailbox.created", resource_type: "mailbox", resource_id: data.id })
  return NextResponse.json({ mailbox: data }, { status: 201 })
}

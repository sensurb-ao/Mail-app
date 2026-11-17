import { createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return NextResponse.json({ error: "Invitation not found or expired." }, { status: 404 })
  const admin = createAdminClient()
  const { data, error } = await admin.from("invitations")
    .select("id,full_name,personal_email,role,mailboxes(email),organizations(name)")
    .eq("token_hash", hashToken(token))
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle()
  if (error || !data) return NextResponse.json({ error: "Invitation not found or expired." }, { status: 404 })
  const organization = Array.isArray(data.organizations) ? data.organizations[0] : data.organizations
  const mailbox = Array.isArray(data.mailboxes) ? data.mailboxes[0] : data.mailboxes
  return NextResponse.json({ fullName: data.full_name, organization: organization?.name ?? "Organization", role: data.role, mailbox: mailbox?.email ?? null }, { headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return NextResponse.json({ error: "Invitation not found or expired." }, { status: 404 })
  const body = await request.json().catch(() => null)
  const password = typeof body?.password === "string" ? body.password : ""
  if (password.length < 12 || password.length > 128) return NextResponse.json({ error: "Choose a password between 12 and 128 characters." }, { status: 400 })

  const admin = createAdminClient()
  const tokenHash = hashToken(token)
  const { data: claimed, error: claimError } = await admin.from("invitations")
    .update({ accepted_at: new Date().toISOString() })
    .eq("token_hash", tokenHash)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("id,organization_id,mailbox_id,full_name,personal_email,role")
    .maybeSingle()
  if (claimError || !claimed) return NextResponse.json({ error: "Invitation not found, expired, or already used." }, { status: 409 })

  if (claimed.role === "user") {
    if (!claimed.mailbox_id) {
      await admin.from("invitations").update({ accepted_at: null }).eq("id", claimed.id)
      return NextResponse.json({ error: "This user invitation is missing a mailbox assignment." }, { status: 409 })
    }
    const { data: mailbox } = await admin.from("mailboxes").select("id,assigned_user_id,status").eq("id", claimed.mailbox_id).eq("organization_id", claimed.organization_id).maybeSingle()
    if (!mailbox || mailbox.assigned_user_id || mailbox.status !== "active") {
      await admin.from("invitations").update({ accepted_at: null }).eq("id", claimed.id)
      return NextResponse.json({ error: "This mailbox is no longer available. Ask your administrator for a new invitation." }, { status: 409 })
    }
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: claimed.personal_email,
    password,
    email_confirm: true,
    user_metadata: { full_name: claimed.full_name },
  })
  if (createError || !created.user) {
    await admin.from("invitations").update({ accepted_at: null }).eq("id", claimed.id)
    return NextResponse.json({ error: "Could not activate this invitation. Contact your administrator." }, { status: 409 })
  }

  const { error: memberError } = await admin.from("organization_members").insert({
    organization_id: claimed.organization_id,
    user_id: created.user.id,
    full_name: claimed.full_name,
    personal_email: claimed.personal_email,
    role: claimed.role,
    status: "active",
  })
  if (memberError) {
    await admin.auth.admin.deleteUser(created.user.id)
    await admin.from("invitations").update({ accepted_at: null }).eq("id", claimed.id)
    return NextResponse.json({ error: "Could not activate this invitation. Contact your administrator." }, { status: 409 })
  }

  if (claimed.role === "user" && claimed.mailbox_id) {
    const { data: assigned, error: assignError } = await admin.from("mailboxes")
      .update({ assigned_user_id: created.user.id })
      .eq("id", claimed.mailbox_id)
      .eq("organization_id", claimed.organization_id)
      .is("assigned_user_id", null)
      .eq("status", "active")
      .select("id")
      .maybeSingle()
    if (assignError || !assigned) {
      await admin.auth.admin.deleteUser(created.user.id)
      await admin.from("invitations").update({ accepted_at: null }).eq("id", claimed.id)
      return NextResponse.json({ error: "Mailbox assignment changed. Contact your administrator for a new invitation." }, { status: 409 })
    }
  }

  if (claimed.role === "admin") {
    await admin.from("organizations").update({ created_by: created.user.id }).eq("id", claimed.organization_id).is("created_by", null)
  }
  await admin.from("audit_logs").insert({ organization_id: claimed.organization_id, actor_user_id: created.user.id, action: "invitation.accepted", resource_type: "organization_member" })
  return NextResponse.json({ ok: true }, { status: 201, headers: { "Cache-Control": "no-store" } })
}

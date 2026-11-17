import { NextResponse } from "next/server"
import { createHash, randomBytes } from "node:crypto"
import { Resend } from "resend"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

export async function POST(request: Request) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const body = await request.json().catch(() => null)
  const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : ""
  const personalEmail = typeof body?.personalEmail === "string" ? body.personalEmail.trim().toLowerCase() : ""
  const mailboxId = typeof body?.mailboxId === "string" && body.mailboxId ? body.mailboxId : null
  const role = body?.role === "admin" ? "admin" : "user"
  if (fullName.length < 2 || fullName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail) || (role === "user" && !mailboxId)) {
    return NextResponse.json({ error: "Enter a name, valid personal email, and a mailbox for user accounts." }, { status: 400 })
  }
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_EMAIL_DOMAIN) return NextResponse.json({ error: "Invitation email is not configured. Check the Resend integration." }, { status: 503 })

  const admin = createAdminClient()
  let mailbox: { id: string; email: string; assigned_user_id: string | null } | null = null
  if (mailboxId) {
    const { data } = await admin.from("mailboxes").select("id,email,assigned_user_id").eq("id", mailboxId).eq("organization_id", context.organizationId).eq("status", "active").maybeSingle()
    mailbox = data
    if (role === "user" && (!mailbox || mailbox.assigned_user_id)) return NextResponse.json({ error: "Choose an active, unassigned mailbox." }, { status: 409 })
  }
  const { data: existing } = await admin.from("organization_members").select("id").eq("organization_id", context.organizationId).eq("personal_email", personalEmail).maybeSingle()
  if (existing) return NextResponse.json({ error: "This person already belongs to the organization." }, { status: 409 })
  const { data: oldInvite } = await admin.from("invitations").select("id,expires_at,accepted_at,revoked_at").eq("organization_id", context.organizationId).eq("personal_email", personalEmail).is("accepted_at", null).is("revoked_at", null).maybeSingle()
  if (oldInvite && new Date(oldInvite.expires_at).getTime() > Date.now()) return NextResponse.json({ error: "This person already has a pending invitation." }, { status: 409 })
  if (oldInvite) await admin.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", oldInvite.id)

  const token = randomBytes(32).toString("base64url")
  const tokenHash = createHash("sha256").update(token).digest("hex")
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString()
  const { data: invitation, error } = await admin.from("invitations").insert({
    organization_id: context.organizationId,
    mailbox_id: role === "user" ? mailbox?.id : null,
    full_name: fullName,
    personal_email: personalEmail,
    token_hash: tokenHash,
    expires_at: expiresAt,
    role,
  }).select("id").single()
  if (error) return NextResponse.json({ error: "Could not create invitation." }, { status: 500 })

  const mailboxText = role === "user" && mailbox ? ` and activate ${mailbox.email}` : " as an organization administrator"
  const inviteUrl = new URL(`/invite/${token}`, request.url).toString()
  const resend = new Resend(process.env.RESEND_API_KEY)
  const sent = await resend.emails.send({
    from: `Mailroom <no-reply@${process.env.RESEND_EMAIL_DOMAIN}>`,
    to: [personalEmail],
    subject: `Invitation to ${context.organizationName}`,
    text: `Hi ${fullName},\n\nYou have been invited to ${context.organizationName}${mailboxText}. This single-use link expires in 72 hours:\n\n${inviteUrl}\n\nIf you were not expecting this invitation, you can ignore this email.`,
  })
  if (sent.error) {
    await admin.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", invitation.id)
    return NextResponse.json({ error: "The invitation was not delivered. Check your verified Resend sending domain." }, { status: 502 })
  }
  await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "member.invited", resource_type: "invitation", resource_id: invitation.id, metadata: { mailbox_email: mailbox?.email ?? "", role } })
  return NextResponse.json({ ok: true }, { status: 201 })
}

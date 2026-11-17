import { NextResponse } from "next/server"
import { Resend } from "resend"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

export async function PATCH(request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { memberId } = await params
  const body = await request.json().catch(() => null)
  const action = body?.action
  const admin = createAdminClient()
  const { data: member } = await admin.from("organization_members").select("id,user_id,personal_email,full_name,status").eq("id", memberId).eq("organization_id", context.organizationId).maybeSingle()
  if (!member) return NextResponse.json({ error: "Member not found." }, { status: 404 })
  if (member.user_id === context.user.id && (action === "suspend" || action === "restore")) return NextResponse.json({ error: "You cannot change your own access status." }, { status: 409 })

  if (action === "suspend" || action === "restore") {
    const status = action === "suspend" ? "suspended" : "active"
    const { error } = await admin.from("organization_members").update({ status }).eq("id", member.id).eq("organization_id", context.organizationId)
    if (error) return NextResponse.json({ error: "Could not update member access." }, { status: 500 })
    await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: `member.${action}ed`, resource_type: "organization_member", resource_id: member.id })
    return NextResponse.json({ ok: true, status })
  }

  if (action === "reset") {
    if (!process.env.RESEND_API_KEY || !process.env.RESEND_EMAIL_DOMAIN) return NextResponse.json({ error: "Resend is not configured for password reset email." }, { status: 503 })
    const redirectTo = new URL("/auth/callback?next=/auth/reset-password", request.url).toString()
    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: member.personal_email, options: { redirectTo } })
    const actionLink = data?.properties?.action_link
    if (error || !actionLink) return NextResponse.json({ error: "Could not create a secure reset link." }, { status: 502 })
    const resend = new Resend(process.env.RESEND_API_KEY)
    const sent = await resend.emails.send({
      from: `Mailroom <no-reply@${process.env.RESEND_EMAIL_DOMAIN}>`,
      to: [member.personal_email],
      subject: "Reset your Mailroom password",
      text: `Hi ${member.full_name},\n\nUse this one-time secure link to set a new password. It expires according to your Supabase Auth settings:\n\n${actionLink}\n\nIf you did not request this, you can ignore this email.`,
    })
    if (sent.error) return NextResponse.json({ error: "The reset email could not be delivered." }, { status: 502 })
    await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "member.password_reset_sent", resource_type: "organization_member", resource_id: member.id })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: "Unsupported member action." }, { status: 400 })
}

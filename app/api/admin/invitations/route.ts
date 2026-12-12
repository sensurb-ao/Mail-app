import { NextResponse } from "next/server"
import { createHash, randomBytes } from "node:crypto"
import { Resend } from "resend"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { createMailbox, normalizeLocalPart } from "@/lib/mailboxes"

export async function POST(request: Request) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const body = await request.json().catch(() => null)
  const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : ""
  const personalEmail = typeof body?.personalEmail === "string" ? body.personalEmail.trim().toLowerCase() : ""
  const role = body?.role === "admin" ? "admin" : "user"
  const newLocalPart = role === "user" ? normalizeLocalPart(body?.newLocalPart) : ""
  const mailboxId = role === "user" && !newLocalPart && typeof body?.mailboxId === "string" && body.mailboxId ? body.mailboxId : null
  if (fullName.length < 2 || fullName.length > 120) return NextResponse.json({ error: "Indique o nome completo da pessoa." }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail)) return NextResponse.json({ error: "Indique um e-mail pessoal válido." }, { status: 400 })
  if (role === "user" && !mailboxId && !newLocalPart) return NextResponse.json({ error: "Escolha ou crie o endereço de e-mail desta pessoa." }, { status: 400 })
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_EMAIL_DOMAIN) return NextResponse.json({ error: "O envio de convites não está configurado. Verifique a integração com o Resend." }, { status: 503 })

  const admin = createAdminClient()
  const { data: existing } = await admin.from("organization_members").select("id").eq("organization_id", context.organizationId).eq("personal_email", personalEmail).maybeSingle()
  if (existing) return NextResponse.json({ error: "Esta pessoa já pertence à organização." }, { status: 409 })
  const { data: oldInvite } = await admin.from("invitations").select("id,expires_at").eq("organization_id", context.organizationId).eq("personal_email", personalEmail).is("accepted_at", null).is("revoked_at", null).maybeSingle()
  if (oldInvite && new Date(oldInvite.expires_at).getTime() > Date.now()) return NextResponse.json({ error: "Esta pessoa já tem um convite pendente." }, { status: 409 })

  let mailbox: { id: string; email: string } | null = null
  let createdMailboxId: string | null = null
  if (newLocalPart) {
    const created = await createMailbox({ organizationId: context.organizationId, actorUserId: context.user.id, localPart: newLocalPart, displayName: fullName })
    if (!created.ok) return NextResponse.json({ error: created.error }, { status: created.status })
    mailbox = created.mailbox
    createdMailboxId = created.mailbox.id
  } else if (mailboxId) {
    const { data } = await admin.from("mailboxes").select("id,email,assigned_user_id").eq("id", mailboxId).eq("organization_id", context.organizationId).eq("status", "active").maybeSingle()
    if (!data || data.assigned_user_id) return NextResponse.json({ error: "Escolha um endereço activo e ainda não atribuído." }, { status: 409 })
    const { data: reserved } = await admin.from("invitations").select("id").eq("mailbox_id", data.id).is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()).limit(1).maybeSingle()
    if (reserved) return NextResponse.json({ error: `O endereço ${data.email} já está reservado num convite pendente.` }, { status: 409 })
    mailbox = data
  }

  const discardCreatedMailbox = async () => {
    if (createdMailboxId) await admin.from("mailboxes").delete().eq("id", createdMailboxId).eq("organization_id", context.organizationId)
  }

  if (oldInvite) await admin.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", oldInvite.id)
  const token = randomBytes(32).toString("base64url")
  const tokenHash = createHash("sha256").update(token).digest("hex")
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString()
  const { data: invitation, error } = await admin.from("invitations").insert({
    organization_id: context.organizationId,
    mailbox_id: mailbox?.id ?? null,
    full_name: fullName,
    personal_email: personalEmail,
    token_hash: tokenHash,
    expires_at: expiresAt,
    role,
  }).select("id").single()
  if (error) {
    await discardCreatedMailbox()
    return NextResponse.json({ error: "Não foi possível criar o convite." }, { status: 500 })
  }

  const mailboxText = mailbox ? (role === "admin" ? ` como administrador(a) da organização e activar ${mailbox.email}` : ` e activar ${mailbox.email}`) : " como administrador(a) da organização"
  const inviteUrl = new URL(`/invite/${token}`, request.url).toString()
  const resend = new Resend(process.env.RESEND_API_KEY)
  const sent = await resend.emails.send({
    from: `Mailroom <no-reply@${process.env.RESEND_EMAIL_DOMAIN}>`,
    to: [personalEmail],
    subject: `Convite para ${context.organizationName} no Mailroom`,
    text: `Hi ${fullName},\n\nYou have been invited to ${context.organizationName}${mailboxText}. This single-use link expires in 72 hours:\n\n${inviteUrl}\n\nIf you were not expecting this invitation, you can ignore this email.`,
  })
  if (sent.error) {
    await admin.from("invitations").delete().eq("id", invitation.id)
    await discardCreatedMailbox()
    return NextResponse.json({ error: "O convite não foi entregue. Verifique o domínio de envio no Resend." }, { status: 502 })
  }
  await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "member.invited", resource_type: "invitation", resource_id: invitation.id, metadata: { mailbox_email: mailbox?.email ?? "", role } })
  return NextResponse.json({ ok: true, mailbox: mailbox?.email ?? null }, { status: 201 })
}

export async function DELETE(request: Request) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Convite inválido." }, { status: 400 })
  const admin = createAdminClient()
  const { data, error } = await admin.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("organization_id", context.organizationId).is("accepted_at", null).is("revoked_at", null).select("id").maybeSingle()
  if (error) return NextResponse.json({ error: "Não foi possível cancelar o convite." }, { status: 500 })
  if (!data) return NextResponse.json({ error: "Este convite já não está pendente." }, { status: 404 })
  await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "member.invitation_revoked", resource_type: "invitation", resource_id: id })
  return NextResponse.json({ ok: true })
}

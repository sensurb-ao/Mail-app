import { createHash, randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { Resend } from "resend"
import { createAdminClient } from "@/lib/supabase/admin"
import { getPlatformAdminContext } from "@/lib/server-auth"

export type PlatformOrganization = {
  id: string
  name: string
  createdAt: string
  members: number
  admins: number
  domains: number
  verifiedDomains: number
  mailboxes: number
  assignedMailboxes: number
}

export async function GET() {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })

  const admin = createAdminClient()
  const [organizations, members, domains, mailboxes] = await Promise.all([
    admin.from("organizations").select("id,name,created_at").order("created_at", { ascending: false }),
    admin.from("organization_members").select("organization_id,role"),
    admin.from("organization_domains").select("organization_id,status"),
    admin.from("mailboxes").select("organization_id,status,assigned_user_id"),
  ])
  const failure = [organizations, members, domains, mailboxes].find((result) => result.error)
  if (failure?.error) return NextResponse.json({ error: "Não foi possível carregar as organizações." }, { status: 500 })

  const items: PlatformOrganization[] = (organizations.data ?? []).map((organization) => {
    const organizationMembers = (members.data ?? []).filter((member) => member.organization_id === organization.id)
    const organizationDomains = (domains.data ?? []).filter((domain) => domain.organization_id === organization.id)
    const organizationMailboxes = (mailboxes.data ?? []).filter((mailbox) => mailbox.organization_id === organization.id)
    return {
      id: organization.id,
      name: organization.name,
      createdAt: organization.created_at,
      members: organizationMembers.length,
      admins: organizationMembers.filter((member) => member.role === "admin").length,
      domains: organizationDomains.length,
      verifiedDomains: organizationDomains.filter((domain) => domain.status === "verified").length,
      mailboxes: organizationMailboxes.length,
      assignedMailboxes: organizationMailboxes.filter((mailbox) => mailbox.assigned_user_id).length,
    }
  })

  return NextResponse.json({ organizations: items }, { headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: Request) {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_EMAIL_DOMAIN) {
    return NextResponse.json({ error: "O envio de convites não está configurado." }, { status: 503 })
  }

  const body = await request.json().catch(() => null)
  const organizationName = typeof body?.organizationName === "string" ? body.organizationName.trim() : ""
  const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : ""
  const personalEmail = typeof body?.personalEmail === "string" ? body.personalEmail.trim().toLowerCase() : ""
  if (organizationName.length < 2 || organizationName.length > 120 || fullName.length < 2 || fullName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail)) {
    return NextResponse.json({ error: "Indique um nome de organização, nome de administrador e e-mail pessoal válidos." }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: organization, error: organizationError } = await admin.from("organizations").insert({ name: organizationName }).select("id").single()
  if (organizationError || !organization) return NextResponse.json({ error: "Não foi possível criar a organização." }, { status: 500 })

  const token = randomBytes(32).toString("base64url")
  const tokenHash = createHash("sha256").update(token).digest("hex")
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString()
  const { error: invitationError } = await admin.from("invitations").insert({
    organization_id: organization.id,
    mailbox_id: null,
    full_name: fullName,
    personal_email: personalEmail,
    token_hash: tokenHash,
    expires_at: expiresAt,
    role: "admin",
  })
  if (invitationError) {
    await admin.from("organizations").delete().eq("id", organization.id)
    return NextResponse.json({ error: "Não foi possível criar o convite do administrador." }, { status: 500 })
  }

  const inviteUrl = new URL(`/invite/${token}`, request.url).toString()
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { error: deliveryError } = await resend.emails.send({
    from: `Mailroom <no-reply@${process.env.RESEND_EMAIL_DOMAIN}>`,
    to: [personalEmail],
    subject: `Configurar ${organizationName} no Mailroom`,
    text: `Hi ${fullName},\n\nYou have been invited to administer ${organizationName}. Open this private link within 72 hours to set your password:\n\n${inviteUrl}\n\nIf you were not expecting this invitation, you can ignore this email.`,
  })
  if (deliveryError) {
    await admin.from("invitations").delete().eq("organization_id", organization.id)
    await admin.from("organizations").delete().eq("id", organization.id)
    return NextResponse.json({ error: "O convite do administrador não foi entregue. Verifique o domínio de envio no Resend." }, { status: 502 })
  }

  return NextResponse.json({ ok: true, organizationId: organization.id }, { status: 201, headers: { "Cache-Control": "no-store" } })
}

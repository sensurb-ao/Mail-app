import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { Resend } from "resend"
import { createAdminClient } from "@/lib/supabase/admin"

function secretMatches(candidate: string, expected: string) {
  const a = Buffer.from(candidate)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  const configuredSecret = process.env.PLATFORM_SETUP_SECRET
  if (!configuredSecret || !process.env.RESEND_API_KEY || !process.env.RESEND_EMAIL_DOMAIN) {
    return NextResponse.json({ error: "Platform setup or invitation email is not configured." }, { status: 503 })
  }
  if (!secretMatches(request.headers.get("x-platform-setup-secret") ?? "", configuredSecret)) {
    return NextResponse.json({ error: "Provisioning is not authorized." }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const organizationName = typeof body?.organizationName === "string" ? body.organizationName.trim() : ""
  const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : ""
  const personalEmail = typeof body?.personalEmail === "string" ? body.personalEmail.trim().toLowerCase() : ""
  if (organizationName.length < 2 || organizationName.length > 120 || fullName.length < 2 || fullName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail)) {
    return NextResponse.json({ error: "Enter a valid organization name, admin name, and personal email." }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: organization, error: organizationError } = await admin.from("organizations").insert({ name: organizationName }).select("id").single()
  if (organizationError || !organization) return NextResponse.json({ error: "Could not create the organization." }, { status: 500 })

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
    return NextResponse.json({ error: "Could not create the administrator invitation." }, { status: 500 })
  }

  const inviteUrl = new URL(`/invite/${token}`, request.url).toString()
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { error: deliveryError } = await resend.emails.send({
    from: `Mailroom <no-reply@${process.env.RESEND_EMAIL_DOMAIN}>`,
    to: [personalEmail],
    subject: `Set up ${organizationName} on Mailroom`,
    text: `Hi ${fullName},\n\nYou have been invited to administer ${organizationName}. Open this private link within 72 hours to set your password:\n\n${inviteUrl}\n\nIf you were not expecting this invitation, you can ignore this email.`,
  })
  if (deliveryError) {
    await admin.from("invitations").delete().eq("organization_id", organization.id)
    await admin.from("organizations").delete().eq("id", organization.id)
    return NextResponse.json({ error: "The administrator invitation was not delivered. Check the verified Resend sending domain." }, { status: 502 })
  }

  return NextResponse.json({ ok: true, organizationId: organization.id }, { status: 201, headers: { "Cache-Control": "no-store" } })
}

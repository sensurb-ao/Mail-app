import { NextResponse } from "next/server"
import { Webhook } from "svix"
import { Resend } from "resend"
import { createAdminClient } from "@/lib/supabase/admin"
import { storeInboundEmail, type InboundMailbox } from "@/lib/inbound-mail"

const MAX_WEBHOOK_BYTES = 1024 * 1024

type ResendEvent = {
  type?: string
  data?: {
    email_id?: string
    id?: string
    to?: string[] | string
    received_for?: string[] | string
    from?: string
    subject?: string
  }
}

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET
  if (!secret) return NextResponse.json({ error: "Webhook signing secret is not configured." }, { status: 503 })

  const contentLength = Number(request.headers.get("content-length") || 0)
  if (contentLength > MAX_WEBHOOK_BYTES) return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 })
  const payload = await request.text()
  if (Buffer.byteLength(payload) > MAX_WEBHOOK_BYTES) return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 })

  const signatureHeaders = {
    "svix-id": request.headers.get("svix-id") || "",
    "svix-timestamp": request.headers.get("svix-timestamp") || "",
    "svix-signature": request.headers.get("svix-signature") || "",
  }
  if (Object.values(signatureHeaders).some((value) => !value)) return NextResponse.json({ error: "Webhook signature headers are missing." }, { status: 400 })

  let event: ResendEvent
  try {
    new Webhook(secret).verify(payload, signatureHeaders)
    event = JSON.parse(payload) as ResendEvent
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature or payload." }, { status: 400 })
  }
  if (!event.type || !event.data) return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 })

  const admin = createAdminClient()
  if (["email.delivered", "email.bounced", "email.failed"].includes(event.type)) {
    const providerId = event.data.email_id || event.data.id
    if (providerId) {
      const status = event.type === "email.delivered" ? "delivered" : event.type === "email.bounced" ? "bounced" : "failed"
      const { error } = await admin.from("emails").update({ status }).eq("provider_message_id", providerId).eq("direction", "outgoing")
      if (error) return NextResponse.json({ error: "Could not record delivery status." }, { status: 500 })
    }
    return NextResponse.json({ received: true })
  }
  if (event.type !== "email.received") return NextResponse.json({ received: true, ignored: true })

  const providerEmailId = event.data.email_id
  const rawRecipients = event.data.received_for ?? event.data.to
  const recipients = Array.isArray(rawRecipients)
    ? [...new Set(rawRecipients.filter((value): value is string => typeof value === "string").map((value) => value.trim().toLowerCase()))]
    : typeof rawRecipients === "string" ? [rawRecipients.trim().toLowerCase()] : []
  if (!providerEmailId || !recipients.length) return NextResponse.json({ error: "Received-email event is missing its identifiers." }, { status: 400 })
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "Receiving service is not configured." }, { status: 503 })

  const { data: mailboxes, error: mailboxError } = await admin
    .from("mailboxes")
    .select("id,organization_id,email,domain_id,status")
    .in("email", recipients)
    .eq("status", "active")
  if (mailboxError) return NextResponse.json({ error: "Could not resolve recipient mailboxes." }, { status: 500 })
  if (!mailboxes?.length) return NextResponse.json({ received: true, skipped: "no-active-mailbox" })

  for (const mailbox of mailboxes) {
    const { data: domain, error } = await admin
      .from("organization_domains")
      .select("status,mx_status")
      .eq("id", mailbox.domain_id)
      .eq("organization_id", mailbox.organization_id)
      .maybeSingle()
    if (error) return NextResponse.json({ error: "Could not verify recipient domain readiness." }, { status: 500 })
    if (domain?.status !== "verified" || domain.mx_status !== "verified") {
      return NextResponse.json({ error: "Inbound delivery is paused until the Resend domain and MX status are verified." }, { status: 503 })
    }
  }

  const resend = new Resend(process.env.RESEND_API_KEY)
  const result = await storeInboundEmail(admin, resend, {
    providerEmailId,
    mailboxes: mailboxes as InboundMailbox[],
    fallbackFrom: event.data.from,
    fallbackSubject: event.data.subject,
  })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ received: true, stored: result.stored })
}

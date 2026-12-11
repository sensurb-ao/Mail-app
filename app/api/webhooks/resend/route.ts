import { NextResponse } from "next/server"
import { Webhook } from "svix"
import { Resend } from "resend"
import { createAdminClient } from "@/lib/supabase/admin"

const MAX_WEBHOOK_BYTES = 1024 * 1024
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
const MAX_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024
const MAX_ATTACHMENTS = 8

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

type ReceivedMessage = {
  from: string
  to: string[]
  cc: string[] | null
  bcc: string[] | null
  subject: string
  text: string | null
  html: string | null
}

type ReceivedAttachment = {
  id: string
  filename: string | null
  content_type: string
  size: number
  download_url: string
}

async function readLimitedBody(response: Response, maxBytes: number): Promise<Buffer | null | "too-large"> {
  if (!response.body) return null
  const reader = response.body.getReader()
  const chunks: Buffer[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        return "too-large"
      }
      chunks.push(Buffer.from(value))
    }
  } finally {
    reader.releaseLock()
  }
  return size ? Buffer.concat(chunks, size) : null
}

function safeFilename(value: string) {
  return value.normalize("NFKC").replace(/[\\/\u0000-\u001f\u007f]/g, "_").slice(0, 180) || "attachment"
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
  const received = await resend.emails.receiving.get(providerEmailId, { html_format: "cid" })
  if (received.error || !received.data) return NextResponse.json({ error: "Could not retrieve message content from Resend." }, { status: 502 })
  const message = received.data as ReceivedMessage
  const attachmentList = await resend.emails.receiving.attachments.list({ emailId: providerEmailId })
  if (attachmentList.error || !attachmentList.data) return NextResponse.json({ error: "Could not retrieve attachment metadata from Resend." }, { status: 502 })
  const listedAttachments = attachmentList.data.data as ReceivedAttachment[]
  if (listedAttachments.length > MAX_ATTACHMENTS) return NextResponse.json({ error: "This message exceeds the eight-attachment limit." }, { status: 413 })

  const files: Array<{ id: string; name: string; contentType: string; bytes: Buffer }> = []
  let totalBytes = 0
  for (const attachment of listedAttachments) {
    if (!attachment.id || !attachment.download_url) return NextResponse.json({ error: "Resend returned incomplete attachment metadata." }, { status: 502 })
    if (attachment.size > MAX_ATTACHMENT_BYTES || totalBytes + attachment.size > MAX_TOTAL_ATTACHMENT_BYTES) {
      return NextResponse.json({ error: "This message exceeds the 25 MB attachment limit." }, { status: 413 })
    }
    let downloadUrl: URL
    try {
      downloadUrl = new URL(attachment.download_url)
    } catch {
      return NextResponse.json({ error: "Resend returned an invalid attachment URL." }, { status: 502 })
    }
    const host = downloadUrl.hostname.toLowerCase()
    const trustedHost = host === "resend.com" || host.endsWith(".resend.com") || host === "amazonaws.com" || host.endsWith(".amazonaws.com") || host === "cloudfront.net" || host.endsWith(".cloudfront.net")
    if (downloadUrl.protocol !== "https:" || !trustedHost) return NextResponse.json({ error: "Resend returned an untrusted attachment URL." }, { status: 502 })
    const response = await fetch(downloadUrl, { redirect: "error", signal: AbortSignal.timeout(8000) }).catch(() => null)
    if (!response?.ok) return NextResponse.json({ error: "Could not download a received attachment." }, { status: 502 })
    const responseLength = Number(response.headers.get("content-length") || 0)
    const remainingBytes = Math.min(MAX_ATTACHMENT_BYTES, MAX_TOTAL_ATTACHMENT_BYTES - totalBytes)
    if (responseLength > remainingBytes) return NextResponse.json({ error: "This message exceeds the attachment size limit." }, { status: 413 })
    const bytes = await readLimitedBody(response, remainingBytes)
    if (bytes === "too-large") return NextResponse.json({ error: "This message exceeds the attachment size limit." }, { status: 413 })
    if (!bytes) return NextResponse.json({ error: "Resend returned an empty attachment." }, { status: 502 })
    totalBytes += bytes.byteLength
    files.push({ id: attachment.id, name: safeFilename(attachment.filename || `attachment-${attachment.id}`), contentType: attachment.content_type || "application/octet-stream", bytes })
  }

  let storedCount = 0
  for (const mailbox of mailboxes) {
    const { data: duplicate, error: duplicateError } = await admin.from("emails").select("id,thread_id").eq("mailbox_id", mailbox.id).eq("provider_message_id", providerEmailId).maybeSingle()
    if (duplicateError) return NextResponse.json({ error: "Could not check for duplicate email delivery." }, { status: 500 })

    let emailId = duplicate?.id
    let threadId = duplicate?.thread_id
    if (!emailId) {
      const { data: inbox, error: folderError } = await admin.from("email_folders").select("id").eq("mailbox_id", mailbox.id).eq("kind", "inbox").maybeSingle()
      if (folderError || !inbox) return NextResponse.json({ error: "Recipient mailbox is missing its inbox folder." }, { status: 500 })
      const subject = message.subject || event.data.subject || ""
      const { data: thread, error: threadError } = await admin.from("email_threads").insert({ organization_id: mailbox.organization_id, mailbox_id: mailbox.id, subject }).select("id").single()
      if (threadError || !thread) return NextResponse.json({ error: "Could not create the message thread." }, { status: 500 })
      threadId = thread.id
      const { data: email, error: emailError } = await admin.from("emails").insert({
        organization_id: mailbox.organization_id,
        mailbox_id: mailbox.id,
        thread_id: thread.id,
        folder_id: inbox.id,
        direction: "incoming",
        sender_email: message.from || event.data.from || "unknown sender",
        recipients: message.to || recipients,
        cc: message.cc || [],
        bcc: message.bcc || [],
        subject,
        body_text: message.text || "",
        body_html: message.html || "",
        status: "received",
        provider_message_id: providerEmailId,
        is_read: false,
      }).select("id").single()
      if (emailError || !email) return NextResponse.json({ error: "Could not store the received message." }, { status: 500 })
      emailId = email.id
    }

    for (const file of files) {
      const path = `${mailbox.organization_id}/${mailbox.id}/${emailId}/${file.id}-${file.name}`
      const { data: existingAttachment, error: attachmentCheckError } = await admin.from("email_attachments").select("id").eq("storage_path", path).maybeSingle()
      if (attachmentCheckError) return NextResponse.json({ error: "Could not check stored attachments." }, { status: 500 })
      if (existingAttachment) continue
      const upload = await admin.storage.from("mail-attachments").upload(path, file.bytes, { contentType: file.contentType, upsert: false })
      if (upload.error) return NextResponse.json({ error: "Could not store a received attachment." }, { status: 500 })
      const { error: metadataError } = await admin.from("email_attachments").insert({ organization_id: mailbox.organization_id, mailbox_id: mailbox.id, email_id: emailId, storage_path: path, file_name: file.name, content_type: file.contentType, size_bytes: file.bytes.byteLength })
      if (metadataError) {
        await admin.storage.from("mail-attachments").remove([path])
        return NextResponse.json({ error: "Could not index a received attachment." }, { status: 500 })
      }
    }

    if (threadId) await admin.from("email_threads").update({ latest_message_at: new Date().toISOString() }).eq("id", threadId)
    storedCount += 1
  }
  return NextResponse.json({ received: true, stored: storedCount })
}

import "server-only"

import { Resend } from "resend"
import { createAdminClient } from "@/lib/supabase/admin"
import { isMissingSchemaError } from "@/lib/mail-trash"

type AdminClient = ReturnType<typeof createAdminClient>

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
const MAX_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024
const MAX_ATTACHMENTS = 8
const MAX_LIST_PAGES = 4
const PAGE_SIZE = 100

export type InboundMailbox = {
  id: string
  organization_id: string
  email: string
}

export type InboundMessage = {
  id: string
  from: string
  to: string[]
  cc: string[] | null
  bcc: string[] | null
  received_for: string[] | null
  subject: string
  text: string | null
  html: string | null
  created_at: string
}

type ReceivedAttachment = {
  id: string
  filename: string | null
  content_type: string
  size: number
  download_url: string
}

type StoredFile = { id: string; name: string; contentType: string; bytes: Buffer }

export type InboundStoreResult =
  | { ok: true; stored: number }
  | { ok: false; error: string; status: number }

function normalizedSubject(subject: string) {
  return subject
    .replace(/^((re|fw|fwd|enc)\s*:\s*)+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}

function safeFilename(value: string) {
  return value.normalize("NFKC").replace(/[\\/\u0000-\u001f\u007f]/g, "_").slice(0, 180) || "attachment"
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

async function downloadAttachments(resend: Resend, providerEmailId: string): Promise<{ ok: true; files: StoredFile[] } | { ok: false; error: string; status: number }> {
  const attachmentList = await resend.emails.receiving.attachments.list({ emailId: providerEmailId })
  if (attachmentList.error || !attachmentList.data) return { ok: false, error: "Não foi possível obter os anexos do Resend.", status: 502 }
  const listed = attachmentList.data.data as ReceivedAttachment[]
  if (listed.length > MAX_ATTACHMENTS) return { ok: false, error: "A mensagem excede o limite de oito anexos.", status: 413 }

  const files: StoredFile[] = []
  let totalBytes = 0
  for (const attachment of listed) {
    if (!attachment.id || !attachment.download_url) return { ok: false, error: "O Resend devolveu metadados de anexo incompletos.", status: 502 }
    if (attachment.size > MAX_ATTACHMENT_BYTES || totalBytes + attachment.size > MAX_TOTAL_ATTACHMENT_BYTES) {
      return { ok: false, error: "A mensagem excede o limite de 25 MB em anexos.", status: 413 }
    }
    let downloadUrl: URL
    try {
      downloadUrl = new URL(attachment.download_url)
    } catch {
      return { ok: false, error: "O Resend devolveu um endereço de anexo inválido.", status: 502 }
    }
    const host = downloadUrl.hostname.toLowerCase()
    const trustedHost = host === "resend.com" || host.endsWith(".resend.com") || host === "amazonaws.com" || host.endsWith(".amazonaws.com") || host === "cloudfront.net" || host.endsWith(".cloudfront.net")
    if (downloadUrl.protocol !== "https:" || !trustedHost) return { ok: false, error: "O Resend devolveu um endereço de anexo não confiável.", status: 502 }
    const response = await fetch(downloadUrl, { redirect: "error", signal: AbortSignal.timeout(8000) }).catch(() => null)
    if (!response?.ok) return { ok: false, error: "Não foi possível descarregar um anexo recebido.", status: 502 }
    const responseLength = Number(response.headers.get("content-length") || 0)
    const remainingBytes = Math.min(MAX_ATTACHMENT_BYTES, MAX_TOTAL_ATTACHMENT_BYTES - totalBytes)
    if (responseLength > remainingBytes) return { ok: false, error: "A mensagem excede o limite de anexos.", status: 413 }
    const bytes = await readLimitedBody(response, remainingBytes)
    if (bytes === "too-large") return { ok: false, error: "A mensagem excede o limite de anexos.", status: 413 }
    if (!bytes) return { ok: false, error: "O Resend devolveu um anexo vazio.", status: 502 }
    totalBytes += bytes.byteLength
    files.push({ id: attachment.id, name: safeFilename(attachment.filename || `attachment-${attachment.id}`), contentType: attachment.content_type || "application/octet-stream", bytes })
  }
  return { ok: true, files }
}

async function findThread(admin: AdminClient, mailbox: InboundMailbox, subject: string, receivedAt: string) {
  const wanted = normalizedSubject(subject)
  const { data, error } = await admin
    .from("email_threads")
    .select("id,subject")
    .eq("mailbox_id", mailbox.id)
    .order("latest_message_at", { ascending: false })
    .limit(40)
  if (error) return { ok: false as const, error: "Não foi possível consultar as conversas da caixa.", status: 500 }
  const match = wanted ? (data ?? []).find((thread) => normalizedSubject(thread.subject) === wanted) : null
  if (match) return { ok: true as const, threadId: match.id as string, existing: true }

  const { data: created, error: insertError } = await admin
    .from("email_threads")
    .insert({ organization_id: mailbox.organization_id, mailbox_id: mailbox.id, subject, latest_message_at: receivedAt, created_at: receivedAt })
    .select("id")
    .single()
  if (insertError || !created) return { ok: false as const, error: "Não foi possível criar a conversa da mensagem.", status: 500 }
  return { ok: true as const, threadId: created.id as string, existing: false }
}

/**
 * Retrieves a received message from Resend and stores it in every matching
 * mailbox. Used by the realtime webhook and by the inbox sync fallback.
 */
export async function storeInboundEmail(
  admin: AdminClient,
  resend: Resend,
  options: { providerEmailId: string; mailboxes: InboundMailbox[]; fallbackFrom?: string; fallbackSubject?: string },
): Promise<InboundStoreResult> {
  const { providerEmailId, mailboxes } = options
  if (!mailboxes.length) return { ok: true, stored: 0 }

  const received = await resend.emails.receiving.get(providerEmailId, { html_format: "cid" })
  if (received.error || !received.data) return { ok: false, error: "Não foi possível obter o conteúdo da mensagem no Resend.", status: 502 }
  const message = received.data as InboundMessage
  const receivedAt = message.created_at || new Date().toISOString()
  const subject = message.subject || options.fallbackSubject || ""
  const sender = message.from || options.fallbackFrom || "remetente desconhecido"

  const attachments = await downloadAttachments(resend, providerEmailId)
  if (!attachments.ok) return attachments

  let stored = 0
  for (const mailbox of mailboxes) {
    const { data: duplicate, error: duplicateError } = await admin
      .from("emails")
      .select("id,thread_id")
      .eq("mailbox_id", mailbox.id)
      .eq("provider_message_id", providerEmailId)
      .maybeSingle()
    if (duplicateError) return { ok: false, error: "Não foi possível verificar a entrega duplicada.", status: 500 }
    if (duplicate) continue

    const { data: tombstone, error: tombstoneError } = await admin
      .from("mail_message_tombstones")
      .select("id")
      .eq("mailbox_id", mailbox.id)
      .eq("provider_message_id", providerEmailId)
      .maybeSingle()
    if (tombstoneError && !isMissingSchemaError(tombstoneError)) return { ok: false, error: "Não foi possível verificar a entrega duplicada.", status: 500 }
    if (tombstone) continue

    const { data: inbox, error: folderError } = await admin
      .from("email_folders")
      .select("id")
      .eq("mailbox_id", mailbox.id)
      .eq("kind", "inbox")
      .maybeSingle()
    if (folderError || !inbox) return { ok: false, error: "A caixa de destino não tem pasta de entrada.", status: 500 }

    const thread = await findThread(admin, mailbox, subject, receivedAt)
    if (!thread.ok) return thread

    const { data: email, error: emailError } = await admin
      .from("emails")
      .insert({
        organization_id: mailbox.organization_id,
        mailbox_id: mailbox.id,
        thread_id: thread.threadId,
        folder_id: inbox.id,
        direction: "incoming",
        sender_email: sender,
        recipients: message.to || [],
        cc: message.cc || [],
        bcc: message.bcc || [],
        subject,
        body_text: message.text || "",
        body_html: message.html || "",
        status: "received",
        provider_message_id: providerEmailId,
        is_read: false,
        created_at: receivedAt,
      })
      .select("id")
      .single()
    if (emailError || !email) return { ok: false, error: "Não foi possível guardar a mensagem recebida.", status: 500 }

    for (const file of attachments.files) {
      const path = `${mailbox.organization_id}/${mailbox.id}/${email.id}/${file.id}-${file.name}`
      const { data: existing, error: attachmentCheckError } = await admin.from("email_attachments").select("id").eq("storage_path", path).maybeSingle()
      if (attachmentCheckError) return { ok: false, error: "Não foi possível verificar os anexos guardados.", status: 500 }
      if (existing) continue
      const upload = await admin.storage.from("mail-attachments").upload(path, file.bytes, { contentType: file.contentType, upsert: false })
      if (upload.error) return { ok: false, error: "Não foi possível guardar um anexo recebido.", status: 500 }
      const { error: metadataError } = await admin.from("email_attachments").insert({
        organization_id: mailbox.organization_id,
        mailbox_id: mailbox.id,
        email_id: email.id,
        storage_path: path,
        file_name: file.name,
        content_type: file.contentType,
        size_bytes: file.bytes.byteLength,
      })
      if (metadataError) {
        await admin.storage.from("mail-attachments").remove([path])
        return { ok: false, error: "Não foi possível indexar um anexo recebido.", status: 500 }
      }
    }

    await admin.from("email_threads").update({ latest_message_at: receivedAt }).eq("id", thread.threadId).eq("mailbox_id", mailbox.id)
    stored += 1
  }
  return { ok: true, stored }
}

/**
 * Lists received messages in the Resend account and imports any that belong to
 * the mailbox but are missing locally. This keeps the inbox working even when a
 * public webhook is unavailable (for example in local development).
 */
export async function syncReceivedMailbox(admin: AdminClient, resend: Resend, mailbox: InboundMailbox) {
  const address = mailbox.email.toLowerCase()
  const ids = new Set<string>()
  let after: string | undefined
  let hasMore = false

  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const listed = await resend.emails.receiving.list({ limit: PAGE_SIZE, ...(after ? { after } : {}) })
    if (listed.error || !listed.data) return { ok: false as const, error: "Não foi possível consultar o correio recebido no Resend.", status: 502 }
    const rows = listed.data.data
    for (const row of rows) {
      const recipients = [...(row.received_for ?? []), ...(row.to ?? [])].map((value) => value.trim().toLowerCase())
      if (recipients.includes(address)) ids.add(row.id)
    }
    hasMore = Boolean(listed.data.has_more)
    after = rows[rows.length - 1]?.id
    if (!hasMore || !after) break
  }

  const candidates = [...ids]
  if (!candidates.length) return { ok: true as const, imported: 0, matched: 0, hasMore }

  const { data: existing, error: existingError } = await admin
    .from("emails")
    .select("provider_message_id")
    .eq("mailbox_id", mailbox.id)
    .in("provider_message_id", candidates)
  if (existingError) return { ok: false as const, error: "Não foi possível verificar as mensagens já recebidas.", status: 500 }
  const known = new Set((existing ?? []).map((row) => row.provider_message_id))

  const { data: tombstones, error: tombstoneError } = await admin
    .from("mail_message_tombstones")
    .select("provider_message_id")
    .eq("mailbox_id", mailbox.id)
    .in("provider_message_id", candidates)
  if (tombstoneError && !isMissingSchemaError(tombstoneError)) return { ok: false as const, error: "Não foi possível verificar as mensagens eliminadas.", status: 500 }
  for (const row of tombstones ?? []) known.add((row as { provider_message_id: string }).provider_message_id)

  const missing = candidates.filter((id) => !known.has(id))

  let imported = 0
  for (const providerEmailId of missing) {
    const result = await storeInboundEmail(admin, resend, { providerEmailId, mailboxes: [mailbox] })
    if (!result.ok) return { ok: false as const, error: result.error, status: result.status, imported }
    imported += result.stored
  }
  return { ok: true as const, imported, matched: candidates.length, hasMore }
}

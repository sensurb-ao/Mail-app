import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"

export const MAX_ATTACHMENT_COUNT = 8
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
export const MAX_TOTAL_ATTACHMENT_BYTES = 25 * 1024 * 1024
const BUCKET = "mail-attachments"

export function parseRecipients(value: FormDataEntryValue | null) {
  const items = String(value ?? "").split(/[;,\n]/).map((item) => item.trim()).filter(Boolean)
  if (items.length > 20 || items.some((email) => !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email))) return null
  return [...new Set(items.map((email) => email.toLowerCase()))]
}

export function getFiles(form: FormData) {
  const values = form.getAll("attachments")
  const files = values.filter((value): value is File => value instanceof File && value.size > 0)
  const total = files.reduce((sum, file) => sum + file.size, 0)
  if (files.length > MAX_ATTACHMENT_COUNT || files.some((file) => file.size > MAX_ATTACHMENT_BYTES) || total > MAX_TOTAL_ATTACHMENT_BYTES) {
    throw new Error("Anexe até 8 ficheiros, máximo de 10 MB cada e 25 MB no total.")
  }
  return files
}

function safeName(value: string) {
  const cleaned = value.normalize("NFKC").replace(/[^A-Za-z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 120)
  return cleaned || "attachment"
}

export async function removeMailAttachments(emailId: string, mailboxId: string, organizationId: string) {
  const admin = createAdminClient()
  const { data } = await admin.from("email_attachments").select("id,storage_path").eq("email_id", emailId).eq("mailbox_id", mailboxId).eq("organization_id", organizationId)
  if (!data?.length) return
  await admin.storage.from(BUCKET).remove(data.map((file) => file.storage_path))
  await admin.from("email_attachments").delete().eq("email_id", emailId).eq("mailbox_id", mailboxId).eq("organization_id", organizationId)
}

export async function storeMailAttachments(files: File[], emailId: string, mailboxId: string, organizationId: string) {
  const admin = createAdminClient()
  const records = []
  for (const file of files) {
    const fileName = safeName(file.name)
    const storagePath = `${organizationId}/${mailboxId}/${emailId}/${crypto.randomUUID()}-${fileName}`
    const contentType = file.type || "application/octet-stream"
    const { error } = await admin.storage.from(BUCKET).upload(storagePath, Buffer.from(await file.arrayBuffer()), { contentType, upsert: false })
    if (error) throw new Error("Não foi possível guardar um anexo em segurança.")
    records.push({ organization_id: organizationId, mailbox_id: mailboxId, email_id: emailId, storage_path: storagePath, file_name: fileName, content_type: contentType, size_bytes: file.size })
  }
  if (!records.length) return []
  const { data, error } = await admin.from("email_attachments").insert(records).select("id,file_name,content_type,size_bytes,storage_path")
  if (error) {
    await admin.storage.from(BUCKET).remove(records.map((record) => record.storage_path))
    throw new Error("Não foi possível guardar os metadados dos anexos.")
  }
  return data ?? []
}

export async function downloadMailAttachments(emailId: string, mailboxId: string, organizationId: string) {
  const admin = createAdminClient()
  const { data, error } = await admin.from("email_attachments").select("id,file_name,content_type,size_bytes,storage_path").eq("email_id", emailId).eq("mailbox_id", mailboxId).eq("organization_id", organizationId)
  if (error || !data) throw new Error("Não foi possível carregar os anexos.")
  const files = []
  for (const item of data) {
    const { data: blob, error: downloadError } = await admin.storage.from(BUCKET).download(item.storage_path)
    if (downloadError || !blob) throw new Error("Não foi possível transferir um anexo em segurança.")
    files.push({ fileName: item.file_name, contentType: item.content_type, content: Buffer.from(await blob.arrayBuffer()).toString("base64") })
  }
  return files
}

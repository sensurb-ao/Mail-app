import { NextResponse } from "next/server"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { getFiles, parseRecipients, removeMailAttachments, storeMailAttachments } from "@/lib/mail-storage"
import { normalizeMailBody } from "@/lib/mail-body"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { supabase, organizationId, mailbox } = context
  const form = await request.formData()
  const mailboxId = String(form.get("mailboxId") ?? "")
  const emailId = String(form.get("emailId") ?? "") || null
  const threadId = String(form.get("threadId") ?? "") || null
  const toText = String(form.get("to") ?? "")
  const ccText = String(form.get("cc") ?? "")
  const bccText = String(form.get("bcc") ?? "")
  const recipients = parseRecipients(form.get("to"))
  const cc = parseRecipients(form.get("cc"))
  const bcc = parseRecipients(form.get("bcc"))
  const subject = String(form.get("subject") ?? "").trim().slice(0, 250)
  const body = normalizeMailBody(form.get("text"), form.get("html"), { allowEmpty: true })
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 })
  const text = body.text
  const html = body.html ?? ""
  let files: File[]
  try { files = getFiles(form) } catch (cause) { return NextResponse.json({ error: cause instanceof Error ? cause.message : "Anexos inválidos." }, { status: 400 }) }
  if (!mailboxId || (toText && !recipients) || (ccText && !cc) || (bccText && !bcc)) return NextResponse.json({ error: "Verifique os endereços dos destinatários e o conteúdo da mensagem." }, { status: 400 })
  if (mailbox.id !== mailboxId || mailbox.organization_id !== organizationId) return NextResponse.json({ error: "Acesso à caixa de e-mail negado." }, { status: 403 })
  const admin = createAdminClient()
  if (threadId) {
    const { data: thread } = await supabase.from("email_threads").select("id").eq("id", threadId).eq("mailbox_id", mailbox.id).eq("organization_id", mailbox.organization_id).maybeSingle()
    if (!thread) return NextResponse.json({ error: "Conversa não encontrada." }, { status: 404 })
  }
  const { data: folder } = await supabase.from("email_folders").select("id").eq("mailbox_id", mailbox.id).eq("kind", "drafts").maybeSingle()
  if (!folder) return NextResponse.json({ error: "A pasta Rascunhos não está disponível." }, { status: 500 })

  let id: string
  if (emailId) {
    const { data, error } = await admin.from("emails").update({ folder_id: folder.id, thread_id: threadId, direction: "outgoing", sender_email: mailbox.email, recipients: recipients ?? [], cc: cc ?? [], bcc: bcc ?? [], subject, body_text: text, body_html: html, status: "draft" }).eq("id", emailId).eq("mailbox_id", mailbox.id).eq("status", "draft").select("id").maybeSingle()
    if (error || !data) return NextResponse.json({ error: "Rascunho não encontrado ou acesso negado." }, { status: 404 })
    id = data.id
  } else {
    const { data, error } = await admin.from("emails").insert({ organization_id: mailbox.organization_id, mailbox_id: mailbox.id, folder_id: folder.id, thread_id: threadId, direction: "outgoing", sender_email: mailbox.email, recipients: recipients ?? [], cc: cc ?? [], bcc: bcc ?? [], subject, body_text: text, body_html: html, status: "draft" }).select("id").single()
    if (error || !data) return NextResponse.json({ error: "Não foi possível guardar o rascunho." }, { status: 500 })
    id = data.id
  }

  try {
    if (files.length) {
      await removeMailAttachments(id, mailbox.id, mailbox.organization_id)
      await storeMailAttachments(files, id, mailbox.id, mailbox.organization_id)
    }
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "Não foi possível guardar o anexo do rascunho." }, { status: 500 })
  }
  return NextResponse.json({ ok: true, id }, { status: 201, headers: { "Cache-Control": "no-store" } })
}

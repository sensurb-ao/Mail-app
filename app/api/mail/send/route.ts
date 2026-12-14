import { NextResponse } from "next/server"
import { Resend } from "resend"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { downloadMailAttachments, getFiles, parseRecipients, removeMailAttachments, storeMailAttachments } from "@/lib/mail-storage"
import { normalizeMailBody } from "@/lib/mail-body"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { supabase, organizationId, mailbox } = context
  const form = await request.formData()
  const mailboxId = String(form.get("mailboxId") ?? "")
  const to = parseRecipients(form.get("to"))
  const cc = parseRecipients(form.get("cc")) ?? []
  const bcc = parseRecipients(form.get("bcc")) ?? []
  const subject = String(form.get("subject") ?? "").trim()
  const body = normalizeMailBody(form.get("text"), form.get("html"))
  const threadId = String(form.get("threadId") ?? "") || null
  const emailId = String(form.get("emailId") ?? "") || null
  let files: File[]
  try { files = getFiles(form) } catch (cause) { return NextResponse.json({ error: cause instanceof Error ? cause.message : "Anexos inválidos." }, { status: 400 }) }
  if (!mailboxId || !to || !to.length || !subject || subject.length > 250) return NextResponse.json({ error: "Indique o assunto, a mensagem e pelo menos um destinatário válido." }, { status: 400 })
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: 400 })
  if (form.get("cc") && !cc.length) return NextResponse.json({ error: "Verifique os endereços em Cc." }, { status: 400 })
  if (form.get("bcc") && !bcc.length) return NextResponse.json({ error: "Verifique os endereços em Bcc." }, { status: 400 })
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "O serviço de envio de correio não está configurado." }, { status: 503 })
  const { text, html } = body

  if (mailbox.id !== mailboxId || mailbox.organization_id !== organizationId) return NextResponse.json({ error: "Acesso à caixa de e-mail negado." }, { status: 403 })
  const admin = createAdminClient()
  const { data: domain } = await admin.from("organization_domains").select("id,provider_domain_id,status").eq("id", mailbox.domain_id).eq("organization_id", mailbox.organization_id).maybeSingle()
  if (!domain || domain.status !== "verified" || !domain.provider_domain_id) return NextResponse.json({ error: "O domínio desta caixa ainda não está verificado para envio." }, { status: 409 })
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { data: providerDomain, error: domainError } = await resend.domains.get(domain.provider_domain_id)
  if (domainError || providerDomain?.status !== "verified") return NextResponse.json({ error: "O Resend ainda não reporta este domínio como verificado." }, { status: 409 })

  let existingDraft: { id: string; thread_id: string | null } | null = null
  if (emailId) {
    const { data } = await supabase.from("emails").select("id,thread_id").eq("id", emailId).eq("mailbox_id", mailbox.id).eq("direction", "outgoing").eq("status", "draft").maybeSingle()
    if (!data) return NextResponse.json({ error: "Rascunho não encontrado ou acesso negado." }, { status: 404 })
    existingDraft = data
  }
  const actualThreadId = threadId || existingDraft?.thread_id || null
  if (actualThreadId) {
    const { data: thread } = await supabase.from("email_threads").select("id").eq("id", actualThreadId).eq("mailbox_id", mailbox.id).eq("organization_id", mailbox.organization_id).maybeSingle()
    if (!thread) return NextResponse.json({ error: "Conversa não encontrada." }, { status: 404 })
  }

  const sentFolder = await supabase.from("email_folders").select("id").eq("mailbox_id", mailbox.id).eq("kind", "sent").maybeSingle()
  if (!sentFolder.data) return NextResponse.json({ error: "A pasta Enviadas não está disponível." }, { status: 500 })
  let thread = actualThreadId
  if (!thread) {
    const { data, error } = await admin.from("email_threads").insert({ organization_id: mailbox.organization_id, mailbox_id: mailbox.id, subject }).select("id").single()
    if (error || !data) return NextResponse.json({ error: "Não foi possível criar a conversa." }, { status: 500 })
    thread = data.id
  }

  let emailRow: { id: string }
  if (existingDraft) {
    const { data, error } = await admin.from("emails").update({ thread_id: thread, folder_id: sentFolder.data.id, direction: "outgoing", sender_email: mailbox.email, recipients: to, cc, bcc, subject, body_text: text, body_html: html ?? "", status: "queued", sent_at: null }).eq("id", existingDraft.id).eq("mailbox_id", mailbox.id).eq("status", "draft").select("id").single()
    if (error || !data) return NextResponse.json({ error: "Não foi possível colocar o rascunho na fila de envio." }, { status: 409 })
    emailRow = data
  } else {
    const { data, error } = await admin.from("emails").insert({ organization_id: mailbox.organization_id, mailbox_id: mailbox.id, thread_id: thread, folder_id: sentFolder.data.id, direction: "outgoing", sender_email: mailbox.email, recipients: to, cc, bcc, subject, body_text: text, body_html: html ?? "", status: "queued" }).select("id").single()
    if (error || !data) return NextResponse.json({ error: "Não foi possível colocar a mensagem na fila de envio." }, { status: 500 })
    emailRow = data
  }

  try {
    if (files.length) {
      await removeMailAttachments(emailRow.id, mailbox.id, mailbox.organization_id)
      await storeMailAttachments(files, emailRow.id, mailbox.id, mailbox.organization_id)
    }
    const storedAttachments = await downloadMailAttachments(emailRow.id, mailbox.id, mailbox.organization_id)
    const displayName = mailbox.display_name.replace(/[\r\n<>]/g, "").slice(0, 100)
    const result = await resend.emails.send({
      from: `${displayName} <${mailbox.email}>`,
      to,
      ...(cc.length ? { cc } : {}),
      ...(bcc.length ? { bcc } : {}),
      subject,
      text,
      ...(html ? { html } : {}),
      ...(storedAttachments.length ? { attachments: storedAttachments.map((file) => ({ filename: file.fileName, content: file.content, contentType: file.contentType })) } : {}),
    }, { idempotencyKey: emailRow.id })
    if (result.error) throw new Error("Resend rejected the message.")
    const sentAt = new Date().toISOString()
    const { error: updateError } = await admin.from("emails").update({ status: "sent", provider_message_id: result.data?.id ?? null, sent_at: sentAt }).eq("id", emailRow.id).eq("mailbox_id", mailbox.id)
    if (updateError) return NextResponse.json({ error: "A mensagem foi aceite pelo servidor, mas não foi possível actualizar o estado. Verifique em Enviadas antes de tentar novamente." }, { status: 502 })
    await admin.from("email_threads").update({ latest_message_at: sentAt, subject }).eq("id", thread).eq("mailbox_id", mailbox.id)
    return NextResponse.json({ ok: true, id: emailRow.id }, { status: 201 })
  } catch {
    await admin.from("emails").update({ status: "failed" }).eq("id", emailRow.id).eq("mailbox_id", mailbox.id)
    return NextResponse.json({ error: "Não foi possível enviar a mensagem. Verifique o domínio e tente novamente." }, { status: 502 })
  }
}

import { NextResponse } from "next/server"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(_request: Request, { params }: { params: Promise<{ attachmentId: string }> }) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { attachmentId } = await params
  if (!UUID_RE.test(attachmentId)) return NextResponse.json({ error: "Identificador de anexo inválido." }, { status: 400 })
  const admin = createAdminClient()
  const { data: attachment } = await admin.from("email_attachments").select("storage_path,file_name").eq("id", attachmentId).eq("mailbox_id", context.mailbox.id).eq("organization_id", context.organizationId).maybeSingle()
  if (!attachment) return NextResponse.json({ error: "Anexo não encontrado." }, { status: 404 })
  const { data, error } = await admin.storage.from("mail-attachments").createSignedUrl(attachment.storage_path, 60, { download: attachment.file_name })
  if (error || !data?.signedUrl) return NextResponse.json({ error: "O anexo não está disponível." }, { status: 404 })
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } })
}

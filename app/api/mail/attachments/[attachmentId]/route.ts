import { NextResponse } from "next/server"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

export async function GET(_request: Request, { params }: { params: Promise<{ attachmentId: string }> }) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { attachmentId } = await params
  const { data: attachment } = await context.supabase.from("email_attachments").select("storage_path,file_name").eq("id", attachmentId).eq("mailbox_id", context.mailbox.id).eq("organization_id", context.organizationId).maybeSingle()
  if (!attachment) return NextResponse.json({ error: "Attachment not found." }, { status: 404 })
  const admin = createAdminClient()
  const { data, error } = await admin.storage.from("mail-attachments").createSignedUrl(attachment.storage_path, 60, { download: attachment.file_name })
  if (error || !data?.signedUrl) return NextResponse.json({ error: "Attachment is not available." }, { status: 404 })
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } })
}

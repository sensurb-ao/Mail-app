import { NextResponse } from "next/server"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const FOLDER_ORDER = ["inbox", "starred", "sent", "drafts", "archive", "spam", "trash"]
const EMAIL_COLUMNS = "id,sender_email,recipients,subject,body_text,body_html,direction,status,is_read,is_starred,created_at,thread_id"

type FolderRow = { id: string; name: string; kind: string }

export async function GET(request: Request) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })

  const admin = createAdminClient()
  const { data: folderRows, error: folderError } = await admin
    .from("email_folders")
    .select("id,name,kind")
    .eq("mailbox_id", context.mailbox.id)
  if (folderError) return NextResponse.json({ error: "Não foi possível carregar as pastas da caixa." }, { status: 500 })

  const folders = ([...(folderRows ?? [])] as FolderRow[]).sort((first, second) => {
    const firstIndex = FOLDER_ORDER.indexOf(first.kind)
    const secondIndex = FOLDER_ORDER.indexOf(second.kind)
    return (firstIndex < 0 ? FOLDER_ORDER.length : firstIndex) - (secondIndex < 0 ? FOLDER_ORDER.length : secondIndex)
  })
  const inbox = folders.find((folder) => folder.kind === "inbox")
  if (!inbox) return NextResponse.json({ error: "A caixa de entrada não está disponível." }, { status: 500 })

  const requested = new URL(request.url).searchParams.get("folder")
  const active = folders.find((folder) => folder.id === requested) ?? inbox

  let query = admin.from("emails").select(EMAIL_COLUMNS).eq("mailbox_id", context.mailbox.id)
  query = active.kind === "starred" ? query.eq("is_starred", true) : query.eq("folder_id", active.id)
  const { data: emails, error: emailError } = await query.order("created_at", { ascending: false }).limit(100)
  if (emailError) return NextResponse.json({ error: "Não foi possível carregar as mensagens." }, { status: 500 })

  const { count, error: countError } = await admin
    .from("emails")
    .select("id", { count: "exact", head: true })
    .eq("mailbox_id", context.mailbox.id)
    .eq("folder_id", inbox.id)
    .eq("is_read", false)

  return NextResponse.json({
    folders,
    activeFolderId: active.id,
    emails: emails ?? [],
    unreadCount: countError ? 0 : count ?? 0,
  }, { headers: { "Cache-Control": "no-store" } })
}

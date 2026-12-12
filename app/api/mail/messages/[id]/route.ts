import { NextResponse } from "next/server"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: RouteContext) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { id } = await params
  const admin = createAdminClient()

  const { data: email, error: emailError } = await admin
    .from("emails")
    .select("id")
    .eq("id", id)
    .eq("mailbox_id", context.mailbox.id)
    .maybeSingle()
  if (emailError) return NextResponse.json({ error: "Não foi possível verificar a mensagem." }, { status: 500 })
  if (!email) return NextResponse.json({ error: "Mensagem não encontrada." }, { status: 404 })

  const { data: attachments, error } = await admin
    .from("email_attachments")
    .select("id,file_name,content_type,size_bytes")
    .eq("email_id", id)
    .eq("mailbox_id", context.mailbox.id)
    .order("created_at")
  if (error) return NextResponse.json({ error: "Não foi possível carregar os anexos." }, { status: 500 })

  return NextResponse.json({ attachments: attachments ?? [] }, { headers: { "Cache-Control": "no-store" } })
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { id } = await params
  const body = await request.json().catch(() => null)
  const action = body?.action
  const admin = createAdminClient()

  const { data: email, error: emailError } = await admin
    .from("emails")
    .select("id")
    .eq("id", id)
    .eq("mailbox_id", context.mailbox.id)
    .maybeSingle()
  if (emailError) return NextResponse.json({ error: "Não foi possível verificar a mensagem." }, { status: 500 })
  if (!email) return NextResponse.json({ error: "Mensagem não encontrada." }, { status: 404 })

  if (action === "read") {
    const { error } = await admin.from("emails").update({ is_read: true }).eq("id", id).eq("mailbox_id", context.mailbox.id)
    if (error) return NextResponse.json({ error: "Não foi possível marcar a mensagem como lida." }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (action === "star") {
    const starred = body?.starred === true
    const { error } = await admin.from("emails").update({ is_starred: starred }).eq("id", id).eq("mailbox_id", context.mailbox.id)
    if (error) return NextResponse.json({ error: "Não foi possível atualizar a mensagem." }, { status: 500 })
    return NextResponse.json({ ok: true, isStarred: starred })
  }

  if (action === "move") {
    const kind = body?.folder
    if (kind !== "archive" && kind !== "spam" && kind !== "trash") {
      return NextResponse.json({ error: "Pasta de destino inválida." }, { status: 400 })
    }
    const { data: folder, error: folderError } = await admin
      .from("email_folders")
      .select("id")
      .eq("mailbox_id", context.mailbox.id)
      .eq("kind", kind)
      .maybeSingle()
    if (folderError) return NextResponse.json({ error: "Não foi possível verificar a pasta de destino." }, { status: 500 })
    if (!folder) return NextResponse.json({ error: "A pasta de destino não está disponível." }, { status: 404 })
    const { error } = await admin.from("emails").update({ folder_id: folder.id }).eq("id", id).eq("mailbox_id", context.mailbox.id)
    if (error) return NextResponse.json({ error: "Não foi possível mover a mensagem." }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: "Ação inválida." }, { status: 400 })
}

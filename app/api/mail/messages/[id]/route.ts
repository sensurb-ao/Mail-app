import { NextResponse } from "next/server"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { deleteMailboxEmails, hasTrashRetentionColumns } from "@/lib/mail-trash"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type RouteContext = { params: Promise<{ id: string }> }

type MessageRow = {
  id: string
  folder_id: string
  deleted_at?: string | null
  trashed_from_folder_id?: string | null
}

async function getTrashFolderId(admin: ReturnType<typeof createAdminClient>, mailboxId: string) {
  const { data, error } = await admin
    .from("email_folders")
    .select("id")
    .eq("mailbox_id", mailboxId)
    .eq("kind", "trash")
    .maybeSingle()
  return { id: data?.id as string | undefined, error }
}

export async function GET(_request: Request, { params }: RouteContext) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { id } = await params
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Identificador de mensagem inválido." }, { status: 400 })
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
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Identificador de mensagem inválido." }, { status: 400 })
  const body = await request.json().catch(() => null)
  const action = body?.action
  const admin = createAdminClient()
  const supportsRetention = await hasTrashRetentionColumns(admin)

  const { data: email, error: emailError } = await admin
    .from("emails")
    .select(supportsRetention ? "id,folder_id,deleted_at,trashed_from_folder_id" : "id,folder_id")
    .eq("id", id)
    .eq("mailbox_id", context.mailbox.id)
    .maybeSingle<MessageRow>()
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

  const trashFolder = await getTrashFolderId(admin, context.mailbox.id)
  const isInTrash = supportsRetention
    ? Boolean(email.deleted_at)
    : Boolean(trashFolder.id && email.folder_id === trashFolder.id)

  if (action === "trash") {
    if (isInTrash) return NextResponse.json({ ok: true })
    if (trashFolder.error) return NextResponse.json({ error: "Não foi possível verificar a pasta de destino." }, { status: 500 })
    if (!trashFolder.id) return NextResponse.json({ error: "A pasta de lixo não está disponível." }, { status: 404 })
    const now = new Date().toISOString()
    const payload = supportsRetention
      ? { folder_id: trashFolder.id, deleted_at: now, trashed_from_folder_id: email.folder_id }
      : { folder_id: trashFolder.id }
    const { error } = await admin
      .from("emails")
      .update(payload)
      .eq("id", id)
      .eq("mailbox_id", context.mailbox.id)
    if (error) return NextResponse.json({ error: "Não foi possível mover a mensagem para o lixo." }, { status: 500 })
    return NextResponse.json({ ok: true, deletedAt: now })
  }

  if (action === "restore") {
    if (!isInTrash) return NextResponse.json({ ok: true })
    const { data: inbox } = await admin
      .from("email_folders")
      .select("id")
      .eq("mailbox_id", context.mailbox.id)
      .eq("kind", "inbox")
      .maybeSingle()
    let targetFolderId = inbox?.id as string | undefined
    if (supportsRetention && email.trashed_from_folder_id) {
      const { data: previous } = await admin
        .from("email_folders")
        .select("id")
        .eq("id", email.trashed_from_folder_id)
        .eq("mailbox_id", context.mailbox.id)
        .maybeSingle()
      if (previous?.id) targetFolderId = previous.id
    }
    if (!targetFolderId) return NextResponse.json({ error: "Não foi possível determinar a pasta de destino." }, { status: 500 })
    const payload = supportsRetention
      ? { folder_id: targetFolderId, deleted_at: null, trashed_from_folder_id: null }
      : { folder_id: targetFolderId }
    const { error } = await admin
      .from("emails")
      .update(payload)
      .eq("id", id)
      .eq("mailbox_id", context.mailbox.id)
    if (error) return NextResponse.json({ error: "Não foi possível restaurar a mensagem." }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (action === "move") {
    if (isInTrash) return NextResponse.json({ error: "Restaure a mensagem antes de a mover." }, { status: 409 })
    const kind = body?.folder
    if (kind !== "archive" && kind !== "spam") {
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

export async function DELETE(_request: Request, { params }: RouteContext) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { id } = await params
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Identificador de mensagem inválido." }, { status: 400 })
  const admin = createAdminClient()
  const supportsRetention = await hasTrashRetentionColumns(admin)

  const { data: email, error } = await admin
    .from("emails")
    .select(supportsRetention ? "id,folder_id,deleted_at" : "id,folder_id")
    .eq("id", id)
    .eq("mailbox_id", context.mailbox.id)
    .maybeSingle<{ id: string; folder_id: string; deleted_at?: string | null }>()
  if (error) return NextResponse.json({ error: "Não foi possível verificar a mensagem." }, { status: 500 })
  if (!email) return NextResponse.json({ error: "Mensagem não encontrada." }, { status: 404 })

  const trashFolder = supportsRetention ? null : await getTrashFolderId(admin, context.mailbox.id)
  const isInTrash = supportsRetention
    ? Boolean(email.deleted_at)
    : Boolean(trashFolder?.id && email.folder_id === trashFolder.id)

  if (!isInTrash) {
    return NextResponse.json({ error: "Mova a mensagem para o lixo antes de a eliminar definitivamente." }, { status: 409 })
  }

  const deleted = await deleteMailboxEmails(admin, context.mailbox.id, context.organizationId, [id])
  if (!deleted) return NextResponse.json({ error: "Não foi possível eliminar a mensagem." }, { status: 500 })
  return NextResponse.json({ ok: true })
}

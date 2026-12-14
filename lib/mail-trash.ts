import "server-only"
import type { createAdminClient } from "@/lib/supabase/admin"
import { TRASH_RETENTION_DAYS } from "@/lib/mail-retention"

const ATTACHMENTS_BUCKET = "mail-attachments"

type Admin = ReturnType<typeof createAdminClient>

type PostgrestLikeError = {
  code?: string | null
  message?: string | null
} | null | undefined

let trashRetentionConfirmed = false

export function isMissingSchemaError(error: PostgrestLikeError) {
  if (!error) return false
  if (error.code === "42703" || error.code === "42P01" || error.code === "PGRST204" || error.code === "PGRST205") {
    return true
  }
  const msg = error.message ?? ""
  return /does not exist|schema cache/i.test(msg)
}

export async function hasTrashRetentionColumns(admin: Admin) {
  if (trashRetentionConfirmed) return true
  const { error } = await admin.from("emails").select("deleted_at").limit(1)
  if (!error) {
    trashRetentionConfirmed = true
    return true
  }
  if (isMissingSchemaError(error)) return false
  return true
}

export function trashCutoffIso(days = TRASH_RETENTION_DAYS) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

async function removeAttachmentObjects(admin: Admin, emailIds: string[]) {
  if (!emailIds.length) return
  const { data } = await admin
    .from("email_attachments")
    .select("storage_path")
    .in("email_id", emailIds)
  const paths = (data ?? [])
    .map((row) => (row as { storage_path?: string }).storage_path)
    .filter((path): path is string => Boolean(path))
  if (paths.length) {
    await admin.storage.from(ATTACHMENTS_BUCKET).remove(paths).catch(() => undefined)
  }
}

/** Permanently removes messages (and their stored attachments) from a mailbox. */
export async function deleteMailboxEmails(admin: Admin, mailboxId: string, organizationId: string, emailIds: string[]) {
  if (!emailIds.length) return 0
  const { data: rows } = await admin
    .from("emails")
    .select("id,provider_message_id")
    .in("id", emailIds)
    .eq("mailbox_id", mailboxId)
    .eq("organization_id", organizationId)
  const tombstones = (rows ?? [])
    .map((row) => row as { provider_message_id?: string | null })
    .map((row) => row.provider_message_id)
    .filter((providerId): providerId is string => Boolean(providerId))
  if (tombstones.length) {
    await admin
      .from("mail_message_tombstones")
      .upsert(
        tombstones.map((providerId) => ({ organization_id: organizationId, mailbox_id: mailboxId, provider_message_id: providerId })),
        { onConflict: "mailbox_id,provider_message_id", ignoreDuplicates: true },
      )
  }
  await removeAttachmentObjects(admin, emailIds)
  const { error } = await admin
    .from("emails")
    .delete()
    .in("id", emailIds)
    .eq("mailbox_id", mailboxId)
    .eq("organization_id", organizationId)
  if (error) return 0
  return emailIds.length
}

/**
 * Deletes messages that have been in the trash for more than 30 days.
 * Runs opportunistically whenever the mailbox is listed or emptied.
 */
export async function purgeExpiredTrash(admin: Admin, mailboxId: string, organizationId: string) {
  if (!(await hasTrashRetentionColumns(admin))) return 0
  const { data, error } = await admin
    .from("emails")
    .select("id")
    .eq("mailbox_id", mailboxId)
    .eq("organization_id", organizationId)
    .not("deleted_at", "is", null)
    .lt("deleted_at", trashCutoffIso())
    .limit(500)
  if (error || !data?.length) return 0
  const ids = data.map((row) => (row as { id: string }).id)
  return deleteMailboxEmails(admin, mailboxId, organizationId, ids)
}

export async function emptyTrash(admin: Admin, mailboxId: string, organizationId: string) {
  const supportsRetention = await hasTrashRetentionColumns(admin)
  if (supportsRetention) {
    const { data, error } = await admin
      .from("emails")
      .select("id")
      .eq("mailbox_id", mailboxId)
      .eq("organization_id", organizationId)
      .not("deleted_at", "is", null)
    if (error || !data?.length) return 0
    const ids = data.map((row) => (row as { id: string }).id)
    return deleteMailboxEmails(admin, mailboxId, organizationId, ids)
  }

  const { data: trashFolder } = await admin
    .from("email_folders")
    .select("id")
    .eq("mailbox_id", mailboxId)
    .eq("kind", "trash")
    .maybeSingle()
  if (!trashFolder?.id) return 0

  const { data, error } = await admin
    .from("emails")
    .select("id")
    .eq("mailbox_id", mailboxId)
    .eq("organization_id", organizationId)
    .eq("folder_id", trashFolder.id)
  if (error || !data?.length) return 0
  const ids = data.map((row) => (row as { id: string }).id)
  return deleteMailboxEmails(admin, mailboxId, organizationId, ids)
}

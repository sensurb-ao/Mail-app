import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"
import { PROFILE_AVATAR_BUCKET } from "@/lib/profile-avatars"
import { isMissingSchemaError } from "@/lib/mail-trash"

async function removeStorageFolder(bucket: string, prefix: string) {
  const admin = createAdminClient()
  const { data: items, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 })
  if (error || !items?.length) return
  const paths = items
    .filter((item) => item.name && item.id)
    .map((item) => `${prefix}/${item.name}`)
  if (paths.length) {
    await admin.storage.from(bucket).remove(paths)
  }
}

export async function removeUserProfileFiles(organizationId: string, userId: string) {
  try {
    await removeStorageFolder(PROFILE_AVATAR_BUCKET, `${organizationId}/${userId}`)
  } catch {
    // Best-effort storage cleanup.
  }
}

export async function deleteUserAccountCompletely(userId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = createAdminClient()

  const [{ data: authData }, { data: memberships }] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from("organization_members").select("organization_id,personal_email").eq("user_id", userId),
  ])

  const avatarPaths = new Set<string>()
  const meta = (authData.user?.user_metadata ?? {}) as { avatar_path?: unknown; signature_path?: unknown }
  if (typeof meta.avatar_path === "string" && meta.avatar_path) avatarPaths.add(meta.avatar_path)
  if (typeof meta.signature_path === "string" && meta.signature_path) avatarPaths.add(meta.signature_path)

  const orgIds = new Set<string>()
  const emails = new Set<string>()
  if (authData.user?.email) emails.add(authData.user.email.toLowerCase())

  for (const row of memberships ?? []) {
    if (row.organization_id) orgIds.add(row.organization_id)
    if (row.personal_email) emails.add(row.personal_email.toLowerCase())
  }

  for (const orgId of orgIds) {
    await removeUserProfileFiles(orgId, userId)
  }
  if (avatarPaths.size > 0) {
    await admin.storage.from(PROFILE_AVATAR_BUCKET).remove(Array.from(avatarPaths)).catch(() => undefined)
  }

  // Release any mailboxes assigned to this user.
  const { error: mailboxError } = await admin
    .from("mailboxes")
    .update({ assigned_user_id: null })
    .eq("assigned_user_id", userId)
  if (mailboxError) {
    return { ok: false, error: "Não foi possível libertar os endereços atribuídos à conta." }
  }

  // Remove organization memberships and platform admin privileges.
  const { error: memberError } = await admin
    .from("organization_members")
    .delete()
    .eq("user_id", userId)
  if (memberError) {
    return { ok: false, error: "Não foi possível remover as associações da conta." }
  }

  const { error: platformAdminError } = await admin
    .from("platform_admins")
    .delete()
    .eq("user_id", userId)
  if (platformAdminError) {
    return { ok: false, error: "Não foi possível remover as permissões de plataforma da conta." }
  }

  // Clean up any pending invitations for this email across organizations.
  for (const email of emails) {
    await admin
      .from("invitations")
      .delete()
      .ilike("personal_email", email)
      .is("accepted_at", null)
  }

  // Hard-delete auth user.
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId, false)
  if (deleteError) {
    const notFound = /not found/i.test(deleteError.message || "")
    if (!notFound) {
      return { ok: false, error: deleteError.message || "Não foi possível apagar a conta de autenticação." }
    }
  }

  return { ok: true }
}

export async function deleteUserIfOrphaned(userId: string): Promise<{ deleted: boolean; error?: string }> {
  const admin = createAdminClient()
  const [{ data: remaining }, { data: platformAdmin }] = await Promise.all([
    admin.from("organization_members").select("id").eq("user_id", userId).limit(1),
    admin.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
  ])

  if (remaining?.length || platformAdmin) {
    return { deleted: false }
  }

  const result = await deleteUserAccountCompletely(userId)
  if (!result.ok) {
    return { deleted: false, error: result.error }
  }
  return { deleted: true }
}

export async function deleteOrganizationCompletely(
  organizationId: string,
): Promise<{ ok: true; deletedUsersCount: number; failedUsers: string[] } | { ok: false; error: string; status: number }> {
  const admin = createAdminClient()

  const { data: org, error: orgLoadError } = await admin
    .from("organizations")
    .select("id,created_by")
    .eq("id", organizationId)
    .maybeSingle()

  if (orgLoadError) return { ok: false, error: "Não foi possível verificar a organização.", status: 500 }
  if (!org) return { ok: false, error: "Organização não encontrada.", status: 404 }

  const [{ data: members }, { data: mailboxes }, { data: attachments }] = await Promise.all([
    admin.from("organization_members").select("user_id").eq("organization_id", organizationId),
    admin.from("mailboxes").select("assigned_user_id").eq("organization_id", organizationId),
    admin.from("email_attachments").select("storage_path").eq("organization_id", organizationId),
  ])

  const candidateUserIds = new Set<string>()
  for (const row of members ?? []) {
    if (row.user_id) candidateUserIds.add(row.user_id)
  }
  for (const row of mailboxes ?? []) {
    if (row.assigned_user_id) candidateUserIds.add(row.assigned_user_id)
  }
  if (org.created_by) candidateUserIds.add(org.created_by)

  // Best-effort storage cleanup before removing DB rows.
  const attachmentPaths = (attachments ?? []).map((row) => row.storage_path).filter(Boolean)
  if (attachmentPaths.length) {
    for (let i = 0; i < attachmentPaths.length; i += 100) {
      await admin.storage.from("mail-attachments").remove(attachmentPaths.slice(i, i + 100)).catch(() => undefined)
    }
  }
  for (const userId of candidateUserIds) {
    await removeUserProfileFiles(organizationId, userId)
  }

  // Delete organization rows in leaf-to-root order so ON DELETE RESTRICT constraints never block removal.
  const tablesInOrder = [
    "email_attachments",
    "emails",
    "email_threads",
    "email_folders",
    "mail_message_tombstones",
    "invitations",
    "mailboxes",
    "organization_domains",
    "audit_logs",
    "organization_members",
  ] as const

  for (const table of tablesInOrder) {
    const { error } = await admin.from(table).delete().eq("organization_id", organizationId)
    if (error && !isMissingSchemaError(error)) {
      return { ok: false, error: `Não foi possível remover os dados da organização (${table}).`, status: 500 }
    }
  }

  const { error: deleteOrgError } = await admin.from("organizations").delete().eq("id", organizationId)
  if (deleteOrgError) {
    return { ok: false, error: "Não foi possível remover a organização.", status: 500 }
  }

  // Remove every associated auth user that no longer belongs to any organization and is not a super admin.
  let deletedUsersCount = 0
  const failedUsers: string[] = []
  for (const userId of candidateUserIds) {
    const result = await deleteUserIfOrphaned(userId)
    if (result.deleted) deletedUsersCount += 1
    else if (result.error) failedUsers.push(userId)
  }

  return { ok: true, deletedUsersCount, failedUsers }
}

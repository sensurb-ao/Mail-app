import "server-only"

import type { User } from "@supabase/supabase-js"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  derivePlatformUserStatus,
  resolveUserDisplayName,
  summarizePlatformUsers,
  type PlatformPendingInvitation,
  type PlatformUser,
  type PlatformUserMembership,
  type PlatformUsersPayload,
} from "@/lib/platform-users"

async function listAllAuthUsers() {
  const admin = createAdminClient()
  const users: User[] = []
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error(error.message || "Não foi possível carregar os utilizadores.")
    const batch = data?.users ?? []
    users.push(...batch)
    if (batch.length < 1000) return users
  }
}

function readMetaFullName(user: User) {
  const meta = (user.user_metadata ?? {}) as { full_name?: unknown }
  const value = typeof meta.full_name === "string" ? meta.full_name.trim().replace(/\s+/g, " ") : ""
  return value || null
}

function buildPlatformUser(
  authUser: User,
  currentUserId: string,
  platformAdminById: Map<string, string>,
  membershipsByUserId: Map<string, PlatformUserMembership[]>,
): PlatformUser {
  const email = authUser.email ?? ""
  const memberships = membershipsByUserId.get(authUser.id) ?? []
  const metaFullName = readMetaFullName(authUser)
  const memberFullName = memberships.find((item) => item.fullName.trim())?.fullName.trim() ?? null
  const fullName = metaFullName ?? memberFullName
  const isPlatformAdmin = platformAdminById.has(authUser.id)
  const emailConfirmed = Boolean(authUser.email_confirmed_at)

  return {
    id: authUser.id,
    fullName,
    displayName: resolveUserDisplayName(fullName, email),
    email,
    isPlatformAdmin,
    platformAdminSince: platformAdminById.get(authUser.id) ?? null,
    emailConfirmed,
    createdAt: authUser.created_at,
    lastSignInAt: authUser.last_sign_in_at ?? null,
    isCurrentUser: authUser.id === currentUserId,
    status: derivePlatformUserStatus({ emailConfirmed, isPlatformAdmin, memberships }),
    memberships,
  }
}

export async function loadPlatformUsersPayload(currentUserId: string): Promise<PlatformUsersPayload> {
  const admin = createAdminClient()
  const nowIso = new Date().toISOString()

  const [authUsers, platformAdmins, organizations, members, mailboxes, invitations] = await Promise.all([
    listAllAuthUsers(),
    admin.from("platform_admins").select("user_id,created_at"),
    admin.from("organizations").select("id,name"),
    admin.from("organization_members").select("id,organization_id,user_id,full_name,personal_email,role,status,created_at").order("created_at", { ascending: true }),
    admin.from("mailboxes").select("id,organization_id,email,assigned_user_id"),
    admin
      .from("invitations")
      .select("id,organization_id,full_name,personal_email,role,mailbox_id,expires_at,created_at")
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false }),
  ])

  const failure = [platformAdmins, organizations, members, mailboxes, invitations].find((result) => result.error)
  if (failure?.error) {
    throw new Error("Não foi possível carregar os dados dos utilizadores da plataforma.")
  }

  const orgNameById = new Map((organizations.data ?? []).map((org) => [org.id, org.name]))
  const platformAdminById = new Map((platformAdmins.data ?? []).map((row) => [row.user_id, row.created_at]))
  const mailboxById = new Map((mailboxes.data ?? []).map((box) => [box.id, box.email]))
  const mailboxByOrgUser = new Map<string, string>()
  for (const box of mailboxes.data ?? []) {
    if (box.assigned_user_id) {
      mailboxByOrgUser.set(`${box.organization_id}:${box.assigned_user_id}`, box.email)
    }
  }

  const membershipsByUserId = new Map<string, PlatformUserMembership[]>()
  for (const member of members.data ?? []) {
    const list = membershipsByUserId.get(member.user_id) ?? []
    list.push({
      memberId: member.id,
      organizationId: member.organization_id,
      organizationName: orgNameById.get(member.organization_id) ?? "Organização",
      fullName: member.full_name,
      personalEmail: member.personal_email,
      role: member.role === "admin" ? "admin" : "user",
      status: member.status === "suspended" ? "suspended" : "active",
      mailboxEmail: mailboxByOrgUser.get(`${member.organization_id}:${member.user_id}`) ?? null,
      createdAt: member.created_at,
    })
    membershipsByUserId.set(member.user_id, list)
  }

  const users = authUsers
    .map((authUser) => buildPlatformUser(authUser, currentUserId, platformAdminById, membershipsByUserId))
    .sort((a, b) => {
      if (a.isCurrentUser !== b.isCurrentUser) return a.isCurrentUser ? -1 : 1
      if (a.isPlatformAdmin !== b.isPlatformAdmin) return a.isPlatformAdmin ? -1 : 1
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

  const pendingInvitations: PlatformPendingInvitation[] = (invitations.data ?? []).map((item) => ({
    id: item.id,
    organizationId: item.organization_id,
    organizationName: orgNameById.get(item.organization_id) ?? "Organização",
    fullName: item.full_name,
    personalEmail: item.personal_email,
    role: item.role === "admin" ? "admin" : "user",
    mailboxEmail: item.mailbox_id ? mailboxById.get(item.mailbox_id) ?? null : null,
    expiresAt: item.expires_at,
    createdAt: item.created_at,
  }))

  const currentUser = users.find((user) => user.isCurrentUser)
  if (!currentUser) {
    throw new Error("Não foi possível carregar os dados da sua conta.")
  }

  return {
    currentUser,
    users,
    invitations: pendingInvitations,
    summary: summarizePlatformUsers(users, pendingInvitations),
  }
}

export async function loadCurrentPlatformAdmin(user: User): Promise<PlatformUser> {
  const admin = createAdminClient()
  const [platformAdmin, members, mailboxes] = await Promise.all([
    admin.from("platform_admins").select("user_id,created_at").eq("user_id", user.id).maybeSingle(),
    admin.from("organization_members").select("id,organization_id,user_id,full_name,personal_email,role,status,created_at,organizations(name)").eq("user_id", user.id).order("created_at", { ascending: true }),
    admin.from("mailboxes").select("organization_id,email").eq("assigned_user_id", user.id),
  ])

  const mailboxByOrg = new Map((mailboxes.data ?? []).map((box) => [box.organization_id, box.email]))
  const memberships: PlatformUserMembership[] = (members.data ?? []).map((row) => {
    const org = Array.isArray(row.organizations) ? row.organizations[0] : row.organizations
    return {
      memberId: row.id,
      organizationId: row.organization_id,
      organizationName: (org as { name?: string } | null)?.name ?? "Organização",
      fullName: row.full_name,
      personalEmail: row.personal_email,
      role: row.role === "admin" ? "admin" : "user",
      status: row.status === "suspended" ? "suspended" : "active",
      mailboxEmail: mailboxByOrg.get(row.organization_id) ?? null,
      createdAt: row.created_at,
    }
  })

  const platformAdminById = new Map<string, string>()
  if (platformAdmin.data?.user_id) {
    platformAdminById.set(platformAdmin.data.user_id, platformAdmin.data.created_at)
  }

  return buildPlatformUser(user, user.id, platformAdminById, new Map([[user.id, memberships]]))
}

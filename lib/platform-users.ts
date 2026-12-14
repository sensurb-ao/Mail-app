export type PlatformUserMembership = {
  memberId: string
  organizationId: string
  organizationName: string
  fullName: string
  personalEmail: string
  role: "admin" | "user"
  status: "active" | "suspended"
  mailboxEmail: string | null
  createdAt: string
}

export type PlatformUserStatus = "active" | "suspended" | "unconfirmed"

export type PlatformUser = {
  id: string
  fullName: string | null
  displayName: string
  email: string
  isPlatformAdmin: boolean
  platformAdminSince: string | null
  emailConfirmed: boolean
  createdAt: string
  lastSignInAt: string | null
  isCurrentUser: boolean
  status: PlatformUserStatus
  memberships: PlatformUserMembership[]
}

export type PlatformPendingInvitation = {
  id: string
  organizationId: string
  organizationName: string
  fullName: string
  personalEmail: string
  role: "admin" | "user"
  mailboxEmail: string | null
  expiresAt: string
  createdAt: string
}

export type PlatformUsersSummary = {
  totalUsers: number
  superAdmins: number
  orgAdmins: number
  orgUsers: number
  withoutOrganization: number
  pendingInvitations: number
}

export type PlatformUsersPayload = {
  currentUser: PlatformUser
  users: PlatformUser[]
  invitations: PlatformPendingInvitation[]
  summary: PlatformUsersSummary
}

export type PlatformUserRoleFilter = "all" | "super_admin" | "admin" | "user" | "unassigned"

export function resolveUserDisplayName(fullName: string | null | undefined, email: string) {
  const cleaned = typeof fullName === "string" ? fullName.trim().replace(/\s+/g, " ") : ""
  if (cleaned) return cleaned
  const local = email.split("@")[0]?.trim()
  return local || "Sem nome"
}

export function derivePlatformUserStatus(input: {
  emailConfirmed: boolean
  isPlatformAdmin: boolean
  memberships: Array<{ status: string }>
}): PlatformUserStatus {
  if (!input.isPlatformAdmin && input.memberships.length > 0 && input.memberships.every((item) => item.status === "suspended")) {
    return "suspended"
  }
  if (!input.emailConfirmed) return "unconfirmed"
  return "active"
}

export function platformUserStatusLabel(status: PlatformUserStatus) {
  if (status === "suspended") return "Suspenso"
  if (status === "unconfirmed") return "Por confirmar"
  return "Activo"
}

export function platformUserInitials(nameOrEmail: string) {
  const parts = nameOrEmail
    .replace(/@.*/, "")
    .split(/[\s._-]+/)
    .filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return (parts[0]?.slice(0, 2) || "SA").toUpperCase()
}

export function summarizePlatformUsers(
  users: PlatformUser[],
  invitations: PlatformPendingInvitation[],
): PlatformUsersSummary {
  return {
    totalUsers: users.length,
    superAdmins: users.filter((user) => user.isPlatformAdmin).length,
    orgAdmins: users.filter((user) => user.memberships.some((item) => item.role === "admin")).length,
    orgUsers: users.filter((user) => user.memberships.some((item) => item.role === "user")).length,
    withoutOrganization: users.filter((user) => !user.isPlatformAdmin && user.memberships.length === 0).length,
    pendingInvitations: invitations.length,
  }
}

export function filterPlatformUsers(
  users: PlatformUser[],
  filters: {
    query?: string
    role?: PlatformUserRoleFilter
    organizationId?: string
  },
) {
  const needle = (filters.query ?? "").trim().toLowerCase()
  const role = filters.role ?? "all"
  const organizationId = filters.organizationId ?? "all"

  return users.filter((user) => {
    if (role === "super_admin" && !user.isPlatformAdmin) return false
    if (role === "admin" && !user.memberships.some((item) => item.role === "admin")) return false
    if (role === "user" && !user.memberships.some((item) => item.role === "user")) return false
    if (role === "unassigned" && (user.isPlatformAdmin || user.memberships.length > 0)) return false

    if (organizationId !== "all" && !user.memberships.some((item) => item.organizationId === organizationId)) {
      return false
    }

    if (!needle) return true

    const haystack = [
      user.id,
      user.fullName,
      user.displayName,
      user.email,
      user.isPlatformAdmin ? "super admin administrador plataforma" : "",
      ...user.memberships.flatMap((item) => [
        item.organizationName,
        item.personalEmail,
        item.mailboxEmail,
        item.role === "admin" ? "administrador admin" : "utilizador user",
      ]),
    ]
    return haystack.some((value) => typeof value === "string" && value.toLowerCase().includes(needle))
  })
}

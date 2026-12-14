import { describe, expect, it } from "vitest"
import {
  derivePlatformUserStatus,
  filterPlatformUsers,
  platformUserInitials,
  resolveUserDisplayName,
  summarizePlatformUsers,
  type PlatformPendingInvitation,
  type PlatformUser,
} from "./platform-users"

const users: PlatformUser[] = [
  {
    id: "u-sa",
    fullName: "Ludovina Quinguaia",
    displayName: "Ludovina Quinguaia",
    email: "mail@pinpoint.co.ao",
    isPlatformAdmin: true,
    platformAdminSince: "2026-12-11T11:29:09Z",
    emailConfirmed: true,
    createdAt: "2026-12-11T11:29:04Z",
    lastSignInAt: "2026-12-14T10:00:00Z",
    isCurrentUser: true,
    status: "active",
    memberships: [],
  },
  {
    id: "u-admin",
    fullName: "Carlos Silva",
    displayName: "Carlos Silva",
    email: "carlos@gmail.com",
    isPlatformAdmin: false,
    platformAdminSince: null,
    emailConfirmed: true,
    createdAt: "2026-12-12T08:00:00Z",
    lastSignInAt: null,
    isCurrentUser: false,
    status: "active",
    memberships: [
      {
        memberId: "m-1",
        organizationId: "org-1",
        organizationName: "Pinpoint Angola",
        fullName: "Carlos Silva",
        personalEmail: "carlos@gmail.com",
        role: "admin",
        status: "active",
        mailboxEmail: "carlos.silva@pinpoint.co.ao",
        createdAt: "2026-12-12T08:00:00Z",
      },
    ],
  },
  {
    id: "u-user",
    fullName: "Ana Paula",
    displayName: "Ana Paula",
    email: "ana@gmail.com",
    isPlatformAdmin: false,
    platformAdminSince: null,
    emailConfirmed: true,
    createdAt: "2026-12-13T08:00:00Z",
    lastSignInAt: null,
    isCurrentUser: false,
    status: "suspended",
    memberships: [
      {
        memberId: "m-2",
        organizationId: "org-2",
        organizationName: "Acme Lda",
        fullName: "Ana Paula",
        personalEmail: "ana@gmail.com",
        role: "user",
        status: "suspended",
        mailboxEmail: "ana@pinpoint.co.ao",
        createdAt: "2026-12-13T08:00:00Z",
      },
    ],
  },
]

const invitations: PlatformPendingInvitation[] = [
  {
    id: "inv-1",
    organizationId: "org-1",
    organizationName: "Pinpoint Angola",
    fullName: "João Neto",
    personalEmail: "joao@gmail.com",
    role: "user",
    mailboxEmail: "joao@pinpoint.co.ao",
    expiresAt: "2026-12-17T08:00:00Z",
    createdAt: "2026-12-14T08:00:00Z",
  },
]

describe("platform-users helpers", () => {
  it("resolves display names and initials safely", () => {
    expect(resolveUserDisplayName("  Ludovina   Quinguaia ", "mail@pinpoint.co.ao")).toBe("Ludovina Quinguaia")
    expect(resolveUserDisplayName(null, "quinguaia2024@gmail.com")).toBe("quinguaia2024")
    expect(platformUserInitials("Ludovina Quinguaia")).toBe("LQ")
    expect(platformUserInitials("quinguaia2024@gmail.com")).toBe("QU")
  })

  it("derives status correctly for confirmed, unconfirmed, and suspended users", () => {
    expect(derivePlatformUserStatus({ emailConfirmed: true, isPlatformAdmin: true, memberships: [] })).toBe("active")
    expect(derivePlatformUserStatus({ emailConfirmed: false, isPlatformAdmin: false, memberships: [] })).toBe("unconfirmed")
    expect(derivePlatformUserStatus({ emailConfirmed: true, isPlatformAdmin: false, memberships: [{ status: "suspended" }] })).toBe("suspended")
    expect(derivePlatformUserStatus({ emailConfirmed: true, isPlatformAdmin: true, memberships: [{ status: "suspended" }] })).toBe("active")
  })

  it("summarizes users and pending invitations", () => {
    expect(summarizePlatformUsers(users, invitations)).toEqual({
      totalUsers: 3,
      superAdmins: 1,
      orgAdmins: 1,
      orgUsers: 1,
      withoutOrganization: 0,
      pendingInvitations: 1,
    })
  })

  it("filters users by role, organization, and search query", () => {
    expect(filterPlatformUsers(users, { role: "super_admin" }).map((u) => u.id)).toEqual(["u-sa"])
    expect(filterPlatformUsers(users, { role: "admin" }).map((u) => u.id)).toEqual(["u-admin"])
    expect(filterPlatformUsers(users, { organizationId: "org-2" }).map((u) => u.id)).toEqual(["u-user"])
    expect(filterPlatformUsers(users, { query: "carlos.silva@" }).map((u) => u.id)).toEqual(["u-admin"])
    expect(filterPlatformUsers(users, { query: "acme" }).map((u) => u.id)).toEqual(["u-user"])
  })
})

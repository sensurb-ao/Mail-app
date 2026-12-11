import { describe, expect, it } from "vitest"
import { getAdminAttention } from "./admin-attention"

const healthy = {
  domain: { status: "verified", mx_status: "verified" },
  mailboxes: [{ id: "box-1", assigned_user_id: "user-1" }],
  members: [{ status: "active" }],
  invitations: [],
  inboundConfigured: true,
}

describe("getAdminAttention", () => {
  it("returns nothing when the organization needs no intervention", () => {
    expect(getAdminAttention(healthy)).toEqual([])
  })

  it("reports only the conditions that need action", () => {
    const items = getAdminAttention({
      ...healthy,
      domain: { status: "verified", mx_status: "pending" },
      mailboxes: [{ id: "box-1", assigned_user_id: null }, { id: "box-2", assigned_user_id: "user-1" }],
      members: [{ status: "active" }, { status: "suspended" }],
    })

    expect(items.map((item) => item.id)).toEqual(["domain", "members", "mailboxes"])
    expect(items[0].title).toBe("Recepção de correio em pausa")
    expect(items[2].section).toBe("Endereços")
  })

  it("flags a missing platform domain", () => {
    expect(getAdminAttention({ ...healthy, domain: null }).map((item) => item.title)).toEqual(["Domínio de e-mail indisponível"])
  })

  it("does not count addresses reserved by a pending invitation as unassigned", () => {
    const items = getAdminAttention({
      ...healthy,
      mailboxes: [{ id: "box-1", assigned_user_id: null }],
      invitations: [{ mailbox_id: "box-1" }],
    })
    expect(items).toEqual([])
  })

  it("includes inbound setup when the webhook is missing", () => {
    expect(getAdminAttention({ ...healthy, inboundConfigured: false }).map((item) => item.id)).toEqual(["inbound"])
  })
})

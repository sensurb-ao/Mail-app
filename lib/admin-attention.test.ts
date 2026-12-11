import { describe, expect, it } from "vitest"
import { getAdminAttention } from "./admin-attention"

const healthy = {
  domains: [{ status: "verified", mx_status: "verified" }],
  mailboxes: [{ assigned_user_id: "user-1" }],
  members: [{ status: "active" }],
  inboundConfigured: true,
}

describe("getAdminAttention", () => {
  it("returns nothing when the organization needs no intervention", () => {
    expect(getAdminAttention(healthy)).toEqual([])
  })

  it("reports only the conditions that need action", () => {
    const items = getAdminAttention({
      domains: [{ status: "verified", mx_status: "verified" }, { status: "pending", mx_status: "failed" }],
      mailboxes: [{ assigned_user_id: null }, { assigned_user_id: "user-1" }],
      members: [{ status: "active" }, { status: "suspended" }],
      inboundConfigured: true,
    })

    expect(items.map((item) => item.id)).toEqual(["domains", "members", "mailboxes"])
    expect(items[0].section).toBe("Domínios")
    expect(items[0].detail).toContain("1 domínio")
  })

  it("includes inbound setup when the webhook is missing", () => {
    expect(getAdminAttention({ ...healthy, inboundConfigured: false }).map((item) => item.id)).toEqual(["inbound"])
  })
})

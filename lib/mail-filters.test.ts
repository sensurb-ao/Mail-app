import { describe, expect, it } from "vitest"
import { filterEmails } from "./mail-filters"
import { trashExpiryLabel } from "./mail-retention"

const emails = [
  { id: "1", sender_email: "ana@empresa.ao", recipients: ["geral@pinpoint.co.ao"], subject: "Proposta", body_text: "Olá" },
  { id: "2", sender_email: "geral@pinpoint.co.ao", recipients: ["carlos@cliente.ao"], subject: "Resposta", body_text: "Segue" },
  { id: "3", sender_email: "Billing <billing@servico.com>", recipients: ["geral@pinpoint.co.ao"], subject: "Factura", body_text: "Anexo" },
]

describe("filterEmails", () => {
  it("filters by sender address", () => {
    expect(filterEmails(emails, "", "ana@empresa.ao", "from").map((email) => email.id)).toEqual(["1"])
  })

  it("filters by recipient address", () => {
    expect(filterEmails(emails, "", "cliente.ao", "to").map((email) => email.id)).toEqual(["2"])
  })

  it("filters by any address", () => {
    expect(filterEmails(emails, "", "pinpoint.co.ao").map((email) => email.id)).toEqual(["1", "2", "3"])
  })

  it("combines free-text search with the e-mail filter", () => {
    expect(filterEmails(emails, "factura", "pinpoint.co.ao").map((email) => email.id)).toEqual(["3"])
  })

  it("returns every message when both filters are empty", () => {
    expect(filterEmails(emails, "", "").map((email) => email.id)).toEqual(["1", "2", "3"])
  })
})

describe("trashExpiryLabel", () => {
  const deletedAt = "2026-01-01T00:00:00.000Z"
  const day = 24 * 60 * 60 * 1000

  it("counts down the 30-day retention window", () => {
    expect(trashExpiryLabel(deletedAt, new Date(deletedAt).getTime() + 10 * day)).toBe("expira em 20 dias")
    expect(trashExpiryLabel(deletedAt, new Date(deletedAt).getTime() + 29 * day)).toBe("expira em 1 dia")
    expect(trashExpiryLabel(deletedAt, new Date(deletedAt).getTime() + 30 * day)).toBe("expira hoje")
  })

  it("returns null when the message was never trashed", () => {
    expect(trashExpiryLabel(null)).toBeNull()
  })
})

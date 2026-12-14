export type EmailScope = "any" | "from" | "to"

type FilterableEmail = {
  sender_email?: string | null
  recipients?: string[] | null
  subject?: string | null
  body_text?: string | null
}

/**
 * Filters the loaded mailbox page by free text and by e-mail address.
 * `scope` decides whether the address is matched against the sender, the
 * recipients, or both.
 */
export function filterEmails<T extends FilterableEmail>(emails: T[], query: string, emailFilter: string, scope: EmailScope = "any"): T[] {
  let list = emails
  const needle = query.trim().toLowerCase()
  if (needle) {
    list = list.filter((email) =>
      `${email.subject ?? ""} ${email.sender_email ?? ""} ${email.recipients?.join(" ") ?? ""} ${email.body_text ?? ""}`
        .toLowerCase()
        .includes(needle),
    )
  }
  const address = emailFilter.trim().toLowerCase()
  if (address) {
    list = list.filter((email) => {
      const from = (email.sender_email ?? "").toLowerCase()
      const to = (email.recipients ?? []).join(" ").toLowerCase()
      if (scope === "from") return from.includes(address)
      if (scope === "to") return to.includes(address)
      return from.includes(address) || to.includes(address)
    })
  }
  return list
}

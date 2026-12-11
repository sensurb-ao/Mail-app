export type AdminAttentionInput = {
  domains: Array<{ status: string; mx_status: string }>
  mailboxes: Array<{ assigned_user_id: string | null }>
  members: Array<{ status: string }>
  inboundConfigured: boolean
}

export type AttentionItem = {
  id: string
  title: string
  detail: string
  section: string
}

/**
 * Derives the small set of conditions that genuinely need an administrator's
 * attention. It only uses metadata already present in the overview payload —
 * never message content.
 */
export function getAdminAttention(input: AdminAttentionInput): AttentionItem[] {
  const items: AttentionItem[] = []

  const pendingDomains = input.domains.filter((domain) => domain.status !== "verified" || domain.mx_status !== "verified").length
  if (pendingDomains) {
    items.push({
      id: "domains",
      title: "Domain verification pending",
      detail: `${pendingDomains} domain${pendingDomains === 1 ? "" : "s"} still need${pendingDomains === 1 ? "s" : ""} DNS verification before inbound mail can flow.`,
      section: "Domains",
    })
  }

  if (!input.inboundConfigured) {
    items.push({
      id: "inbound",
      title: "Inbound delivery not connected",
      detail: "The inbound webhook still needs to be registered for this deployment.",
      section: "Settings",
    })
  }

  const suspendedMembers = input.members.filter((member) => member.status === "suspended").length
  if (suspendedMembers) {
    items.push({
      id: "members",
      title: "Suspended accounts",
      detail: `${suspendedMembers} account${suspendedMembers === 1 ? "" : "s"} are inactive and need review.`,
      section: "Users",
    })
  }

  const unassignedMailboxes = input.mailboxes.filter((mailbox) => !mailbox.assigned_user_id).length
  if (unassignedMailboxes) {
    items.push({
      id: "mailboxes",
      title: "Unassigned mailboxes",
      detail: `${unassignedMailboxes} address${unassignedMailboxes === 1 ? "" : "es"} can be assigned to a user.`,
      section: "Email Addresses",
    })
  }

  return items
}

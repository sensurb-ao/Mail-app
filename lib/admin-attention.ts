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
      title: "Verificação de domínio pendente",
      detail: `${pendingDomains} domínio${pendingDomains === 1 ? "" : "s"} ainda precisa${pendingDomains === 1 ? "" : "m"} de verificação DNS antes de receber correio.`,
      section: "Domínios",
    })
  }

  if (!input.inboundConfigured) {
    items.push({
      id: "inbound",
      title: "Recepção de correio não ligada",
      detail: "O webhook de recepção ainda precisa de ser registado para este ambiente.",
      section: "Definições",
    })
  }

  const suspendedMembers = input.members.filter((member) => member.status === "suspended").length
  if (suspendedMembers) {
    items.push({
      id: "members",
      title: "Contas suspensas",
      detail: `${suspendedMembers} conta${suspendedMembers === 1 ? "" : "s"} ${suspendedMembers === 1 ? "está inactiva e precisa" : "estão inactivas e precisam"} de revisão.`,
      section: "Utilizadores",
    })
  }

  const unassignedMailboxes = input.mailboxes.filter((mailbox) => !mailbox.assigned_user_id).length
  if (unassignedMailboxes) {
    items.push({
      id: "mailboxes",
      title: "Caixas não atribuídas",
      detail: `${unassignedMailboxes} endereço${unassignedMailboxes === 1 ? "" : "s"} pode${unassignedMailboxes === 1 ? "" : "m"} ser atribuído a um utilizador.`,
      section: "Endereços de e-mail",
    })
  }

  return items
}

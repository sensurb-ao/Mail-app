export type AdminAttentionInput = {
  domain: { status: string; mx_status: string } | null
  mailboxes: Array<{ id: string; assigned_user_id: string | null }>
  members: Array<{ status: string }>
  invitations: Array<{ mailbox_id: string | null }>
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

  if (!input.domain || input.domain.status !== "verified") {
    items.push({
      id: "domain",
      title: "Domínio de e-mail indisponível",
      detail: "O domínio da plataforma ainda não está pronto para enviar. Contacte o suporte da plataforma.",
      section: "Definições",
    })
  } else if (input.domain.mx_status !== "verified") {
    items.push({
      id: "domain",
      title: "Recepção de correio em pausa",
      detail: "O registo MX do domínio da plataforma ainda não está verificado no Resend.",
      section: "Definições",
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
      section: "Pessoas",
    })
  }

  const reserved = new Set(input.invitations.map((invitation) => invitation.mailbox_id).filter(Boolean))
  const unassignedMailboxes = input.mailboxes.filter((mailbox) => !mailbox.assigned_user_id && !reserved.has(mailbox.id)).length
  if (unassignedMailboxes) {
    items.push({
      id: "mailboxes",
      title: "Endereços sem dono",
      detail: `${unassignedMailboxes} endereço${unassignedMailboxes === 1 ? "" : "s"} pode${unassignedMailboxes === 1 ? "" : "m"} ser atribuído${unassignedMailboxes === 1 ? "" : "s"} a uma pessoa.`,
      section: "Endereços",
    })
  }

  return items
}

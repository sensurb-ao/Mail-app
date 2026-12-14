export type AdminIdentity = {
  userId: string
  organizationId: string
  fullName: string
  email: string
  organizationName: string
  resendWebhookConfigured: boolean
}

export type AdminMember = { id: string; user_id: string; full_name: string; personal_email: string; role: string; status: string; created_at: string }
export type AdminMailbox = { id: string; email: string; display_name: string; status: string; assigned_user_id: string | null; created_at: string }
export type AdminInvitation = { id: string; full_name: string; personal_email: string; role: string; mailbox_id: string | null; expires_at: string; created_at: string }
export type AdminDomain = { id: string; domain: string; status: string; spf_status: string; dkim_status: string; mx_status: string }

export type AdminOverview = {
  domain: AdminDomain | null
  domainName: string | null
  domainError: string | null
  members: AdminMember[]
  mailboxes: AdminMailbox[]
  invitations: AdminInvitation[]
  incomingCount: number
  outgoingCount: number
  activity: Array<{ id: string; action: string; resource_type: string; created_at: string; metadata: Record<string, string> | null }>
}

export const ADMIN_SECTIONS = ["Visão geral", "Pessoas", "Endereços", "Actividade", "Definições"] as const
export type AdminSection = (typeof ADMIN_SECTIONS)[number]

export type DrawerState =
  | { kind: "invite"; mailboxId?: string }
  | { kind: "mailbox" }
  | { kind: "member"; memberId: string }
  | null

const STATUS_LABELS: Record<string, string> = {
  verified: "Verificado",
  pending: "Pendente",
  failed: "Falhou",
  active: "Activo",
  suspended: "Suspenso",
  invited: "Convite enviado",
}

const ROLE_LABELS: Record<string, string> = { admin: "Administrador", user: "Utilizador" }

const ACTIVITY_LABELS: Record<string, string> = {
  "domain.added": "Domínio adicionado",
  "domain.verification_checked": "Estado do domínio verificado",
  "mailbox.created": "Endereço criado",
  "member.invited": "Convite enviado",
  "member.invitation_revoked": "Convite cancelado",
  "invitation.accepted": "Convite aceite",
  "member.updated": "Dados de membro actualizados",
  "member.suspended": "Acesso suspenso",
  "member.restored": "Acesso restaurado",
  "member.restoreed": "Acesso restaurado",
  "member.removed": "Conta removida",
  "member.password_reset_sent": "Ligação de nova palavra-passe enviada",
  "organization.updated": "Organização actualizada",
}

export const statusLabel = (status: string) => STATUS_LABELS[status] ?? status
export const roleLabel = (role: string) => ROLE_LABELS[role] ?? role
export const activityLabel = (action: string) => ACTIVITY_LABELS[action] ?? action.replaceAll(/[._]/g, " ")

export function activityDetail(item: AdminOverview["activity"][number]) {
  const metadata = item.metadata ?? {}
  return metadata.email || metadata.mailbox_email || metadata.name || ""
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?"
}

export function suggestLocalPart(fullName: string) {
  const parts = fullName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return ""
  return (parts.length > 1 ? `${parts[0]}.${parts[parts.length - 1]}` : parts[0]).slice(0, 64)
}

export function matchesQuery(query: string, ...values: Array<string | null | undefined>) {
  const needle = query.trim().toLowerCase()
  return !needle || values.some((value) => value?.toLowerCase().includes(needle))
}

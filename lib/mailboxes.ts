import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"
import { ensureOrganizationDomain } from "@/lib/organization-domain"

export type CreatedMailbox = { id: string; email: string; display_name: string; status: string; assigned_user_id: string | null; created_at: string }

type CreateMailboxResult =
  | { ok: true; mailbox: CreatedMailbox }
  | { ok: false; error: string; status: number }

export function normalizeLocalPart(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : ""
}

export async function createMailbox({ organizationId, actorUserId, localPart, displayName }: {
  organizationId: string
  actorUserId: string
  localPart: string
  displayName: string
}): Promise<CreateMailboxResult> {
  if (!/^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/.test(localPart)) return { ok: false, error: "O endereço só pode ter letras minúsculas, números, pontos, hífenes e sublinhados.", status: 400 }
  if (!displayName || displayName.length > 120) return { ok: false, error: "Indique um nome de apresentação.", status: 400 }

  const domain = await ensureOrganizationDomain(organizationId)
  if (!domain.ok) return domain
  if (domain.domain.status !== "verified") return { ok: false, error: `O domínio ${domain.domain.domain} ainda não está verificado no Resend.`, status: 409 }

  const admin = createAdminClient()
  const email = `${localPart}@${domain.domain.domain}`
  const { data: taken, error: takenError } = await admin.from("mailboxes").select("id").eq("email", email).limit(1).maybeSingle()
  if (takenError) return { ok: false, error: "Não foi possível verificar se o endereço está livre.", status: 500 }
  if (taken) return { ok: false, error: `O endereço ${email} já está a ser usado.`, status: 409 }

  const { data, error } = await admin
    .from("mailboxes")
    .insert({ organization_id: organizationId, domain_id: domain.domain.id, local_part: localPart, email, display_name: displayName })
    .select("id,email,display_name,status,assigned_user_id,created_at")
    .single()
  if (error || !data) {
    const conflict = error?.code === "23505"
    return { ok: false, error: conflict ? `O endereço ${email} já está a ser usado.` : "Não foi possível criar o endereço.", status: conflict ? 409 : 500 }
  }
  await admin.from("audit_logs").insert({ organization_id: organizationId, actor_user_id: actorUserId, action: "mailbox.created", resource_type: "mailbox", resource_id: data.id, metadata: { email } })
  return { ok: true, mailbox: data }
}

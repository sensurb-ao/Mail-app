import "server-only"

import { cache } from "react"
import type { User } from "@supabase/supabase-js"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>

type OrganizationMembership = {
  id: string
  organization_id: string
  user_id: string
  full_name: string
  personal_email: string
  role: string
  status: string
  organizations: { name: string } | { name: string }[] | null
}

type WorkspaceContext = {
  supabase: SupabaseServerClient
  user: User | null
  membership: OrganizationMembership | null
  error: string | null
  status?: 503
}

type PlatformAdminContext =
  | { ok: true; supabase: SupabaseServerClient; user: User }
  | { ok: false; error: string; status: 401 | 403 | 503 }

export const getWorkspaceContext = cache(async (): Promise<WorkspaceContext> => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { supabase, user: null, membership: null, error: null }

  const { data: memberships, error } = await supabase
    .from("organization_members")
    .select("id,organization_id,user_id,full_name,personal_email,role,status,organizations(name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)

  if (error) return { supabase, user, membership: null, error: "Não foi possível verificar o acesso ao espaço de trabalho.", status: 503 }
  return { supabase, user, membership: (memberships?.[0] as OrganizationMembership | undefined) ?? null, error: null }
})

export async function getPlatformAdminStatus(userId: string) {
  const { data, error } = await createAdminClient()
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) return { isPlatformAdmin: false, error: "Não foi possível verificar o acesso de administrador da plataforma." }
  return { isPlatformAdmin: Boolean(data), error: null }
}

export async function getPlatformAdminContext(): Promise<PlatformAdminContext> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "Autenticação necessária", status: 401 }

  const status = await getPlatformAdminStatus(user.id)
  if (status.error) return { ok: false, error: status.error, status: 503 }
  if (!status.isPlatformAdmin) return { ok: false, error: "É necessário acesso de super admin da plataforma", status: 403 }

  return { ok: true, supabase, user }
}

function getOrganizationName(membership: OrganizationMembership) {
  const organization = Array.isArray(membership.organizations) ? membership.organizations[0] : membership.organizations
  return organization?.name ?? "Espaço de trabalho"
}

export async function getAdminContext() {
  const context = await getWorkspaceContext()
  if (context.error) return { error: context.error, status: context.status ?? 503 }
  if (!context.user) return { error: "Autenticação necessária", status: 401 as const }
  if (!context.membership || context.membership.role !== "admin") return { error: "É necessário acesso de administrador", status: 403 as const }

  return {
    supabase: context.supabase,
    user: context.user,
    organizationId: context.membership.organization_id,
    fullName: context.membership.full_name,
    email: context.membership.personal_email,
    organizationName: getOrganizationName(context.membership),
  }
}

export async function getUserMailboxContext(requestedMailboxId?: string) {
  const context = await getWorkspaceContext()
  if (context.error) return { error: context.error, status: context.status ?? 503 }
  if (!context.user) return { error: "Autenticação necessária", status: 401 as const }
  if (!context.membership) return { error: "Acesso à caixa de e-mail negado.", status: 403 as const }

  const { data: mailbox, error } = await context.supabase
    .from("mailboxes")
    .select("id,organization_id,email,display_name,domain_id,status")
    .eq("organization_id", context.membership.organization_id)
    .eq("assigned_user_id", context.user.id)
    .eq("status", "active")
    .limit(1)
    .maybeSingle()

  if (error) return { error: "Não foi possível verificar o acesso à caixa de e-mail.", status: 503 as const }
  if (!mailbox) return { error: "Ainda não existe uma caixa de e-mail atribuída à sua conta. Peça ao administrador da organização.", status: 404 as const }
  if (requestedMailboxId && requestedMailboxId !== mailbox.id) return { error: "Acesso à caixa de e-mail negado.", status: 403 as const }

  const meta = (context.user.user_metadata ?? {}) as {
    avatar_path?: string | null
    signature_html?: string | null
    signature_text?: string | null
  }

  const { loadSignatureDocument } = await import("@/lib/profile-avatars")
  const signature = await loadSignatureDocument(
    context.membership.organization_id,
    context.user.id,
    typeof meta.signature_html === "string" ? meta.signature_html : null,
    typeof meta.signature_text === "string" ? meta.signature_text : null,
  )

  return {
    supabase: context.supabase,
    user: context.user,
    organizationId: context.membership.organization_id,
    fullName: context.membership.full_name,
    email: context.membership.personal_email,
    organizationName: getOrganizationName(context.membership),
    role: context.membership.role as "admin" | "user",
    avatarPath: typeof meta.avatar_path === "string" ? meta.avatar_path : null,
    mailbox: {
      ...mailbox,
      signature_html: signature.html || null,
      signature_text: signature.text || null,
    },
  }
}

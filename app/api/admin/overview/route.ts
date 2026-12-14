import { NextResponse } from "next/server"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { ensureOrganizationDomain, getPlatformDomainName } from "@/lib/organization-domain"

export async function GET() {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const admin = createAdminClient()
  const orgId = context.organizationId
  const [domain, members, mailboxes, invitations, inbound, outbound, activity] = await Promise.all([
    ensureOrganizationDomain(orgId),
    admin.from("organization_members").select("id,user_id,full_name,personal_email,role,status,created_at").eq("organization_id", orgId).order("created_at", { ascending: false }),
    admin.from("mailboxes").select("id,email,display_name,status,assigned_user_id,created_at").eq("organization_id", orgId).order("created_at", { ascending: false }),
    admin.from("invitations").select("id,full_name,personal_email,role,mailbox_id,expires_at,created_at").eq("organization_id", orgId).is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }),
    admin.from("emails").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("direction", "incoming"),
    admin.from("emails").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("direction", "outgoing"),
    admin.from("audit_logs").select("id,actor_user_id,action,resource_type,resource_id,metadata,created_at").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(30),
  ])
  const failure = [members, mailboxes, invitations, inbound, outbound, activity].find((result) => result.error)
  if (failure?.error) return NextResponse.json({ error: "Não foi possível carregar os dados da organização." }, { status: 500 })
  return NextResponse.json({
    domain: domain.ok ? domain.domain : null,
    domainName: await getPlatformDomainName(),
    domainError: domain.ok ? null : domain.error,
    members: members.data ?? [],
    mailboxes: mailboxes.data ?? [],
    invitations: invitations.data ?? [],
    incomingCount: inbound.count ?? 0,
    outgoingCount: outbound.count ?? 0,
    activity: activity.data ?? [],
  })
}

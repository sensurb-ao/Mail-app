import { NextResponse } from "next/server"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

export async function GET() {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const admin = createAdminClient()
  const orgId = context.organizationId
  const [members, mailboxes, domains, inbound, outbound, activity] = await Promise.all([
    admin.from("organization_members").select("id,user_id,full_name,personal_email,role,status,created_at").eq("organization_id", orgId).order("created_at", { ascending: false }),
    admin.from("mailboxes").select("id,email,display_name,status,assigned_user_id,created_at,organization_domains(domain)").eq("organization_id", orgId).order("created_at", { ascending: false }),
    admin.from("organization_domains").select("id,domain,status,spf_status,dkim_status,mx_status,dns_records,created_at").eq("organization_id", orgId).order("created_at", { ascending: false }),
    admin.from("emails").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("direction", "incoming"),
    admin.from("emails").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("direction", "outgoing"),
    admin.from("audit_logs").select("id,actor_user_id,action,resource_type,resource_id,metadata,created_at").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(30),
  ])
  const failure = [members, mailboxes, domains, inbound, outbound, activity].find((result) => result.error)
  if (failure?.error) return NextResponse.json({ error: "Could not load organization data." }, { status: 500 })
  return NextResponse.json({ members: members.data ?? [], mailboxes: mailboxes.data ?? [], domains: domains.data ?? [], incomingCount: inbound.count ?? 0, outgoingCount: outbound.count ?? 0, activity: activity.data ?? [] })
}

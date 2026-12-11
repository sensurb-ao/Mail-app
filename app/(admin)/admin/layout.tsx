import { redirect } from "next/navigation"
import { AccessState } from "@/components/shared/access-state"
import { getPlatformAdminStatus, getWorkspaceContext } from "@/lib/server-auth"

export default async function AdminRouteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const context = await getWorkspaceContext()
  if (!context.user) redirect("/")
  if (context.error) return <AccessState title="Workspace unavailable" message={context.error} />
  const platformAdmin = await getPlatformAdminStatus(context.user.id)
  if (platformAdmin.error) return <AccessState title="Platform access unavailable" message={platformAdmin.error} />
  if (platformAdmin.isPlatformAdmin) redirect("/platform/setup")
  if (!context.membership) return <AccessState title="Workspace access pending" message="Your account is not assigned to an organization. Contact your organization administrator." />
  if (context.membership.role !== "admin") {
    if (context.membership.role === "user") redirect("/mail")
    return <AccessState title="Access denied" message="This account does not have administrator access." />
  }
  return children
}

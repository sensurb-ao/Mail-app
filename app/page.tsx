import { redirect } from "next/navigation"
import { AccessState } from "@/components/shared/access-state"
import { LoginScreen } from "@/components/login-screen"
import { getPlatformAdminStatus, getWorkspaceContext } from "@/lib/server-auth"

export default async function Home() {
  const context = await getWorkspaceContext()
  if (context.error) return <AccessState title="Workspace unavailable" message={context.error} />

  if (!context.user) return <LoginScreen />

  const platformAdmin = await getPlatformAdminStatus(context.user.id)
  if (platformAdmin.error) return <AccessState title="Platform access unavailable" message={platformAdmin.error} />
  if (platformAdmin.isPlatformAdmin) redirect("/platform/setup")

  if (!context.membership) {
    return <AccessState title="Workspace access pending" message="Your account is not assigned to an organization. Contact your organization administrator." />
  }

  if (context.membership.role === "admin") redirect("/admin")
  if (context.membership.role === "user") redirect("/mail")
  return <AccessState title="Access denied" message="This account does not have an application role." />
}

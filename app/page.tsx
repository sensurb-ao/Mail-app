import { redirect } from "next/navigation"
import { createAdminClient } from "@/lib/supabase/admin"
import { AccessState } from "@/components/shared/access-state"
import { LoginScreen } from "@/components/login-screen"
import { PlatformProvisioner } from "@/components/platform-provisioner"
import { getWorkspaceContext } from "@/lib/server-auth"

export default async function Home() {
  const context = await getWorkspaceContext()
  if (context.error) return <AccessState title="Workspace unavailable" message={context.error} />

  if (!context.user) {
    const admin = createAdminClient()
    const { count, error } = await admin.from("organizations").select("id", { count: "exact", head: true })
    if (error) return <AccessState title="Workspace unavailable" message="The organization setup could not be checked. Please try again." />
    return count === 0 ? <PlatformProvisioner configured={Boolean(process.env.PLATFORM_SETUP_SECRET)} /> : <LoginScreen />
  }

  if (!context.membership) {
    return <AccessState title="Workspace access pending" message="Your account is not assigned to an organization. Contact your organization administrator." />
  }

  if (context.membership.role === "admin") redirect("/admin")
  if (context.membership.role === "user") redirect("/mail")
  return <AccessState title="Access denied" message="This account does not have an application role." />
}

import { redirect } from "next/navigation"
import { AccessState } from "@/components/shared/access-state"
import { PlatformAdminLogin } from "@/components/platform-admin-login"
import { getPlatformAdminContext } from "@/lib/server-auth"

export default async function PlatformAdminLoginPage() {
  const context = await getPlatformAdminContext()
  if (!context.ok) {
    if (context.status === 401) return <PlatformAdminLogin />
    if (context.status === 403) redirect("/")
    return <AccessState title="Platform access unavailable" message={context.error} />
  }
  redirect("/platform/setup")
}

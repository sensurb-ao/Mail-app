import { redirect } from "next/navigation"
import { AccessState } from "@/components/shared/access-state"
import { PlatformProvisioner } from "@/components/platform-provisioner"
import { getPlatformAdminContext } from "@/lib/server-auth"
import { getPlatformDomainName } from "@/lib/organization-domain"

export default async function PlatformSetupPage() {
  const context = await getPlatformAdminContext()
  if (!context.ok) {
    if (context.status === 401) redirect("/platform/login")
    if (context.status === 403) redirect("/")
    return <AccessState title="Acesso à plataforma indisponível" message={context.error} />
  }
  return <PlatformProvisioner domainName={await getPlatformDomainName()} />
}

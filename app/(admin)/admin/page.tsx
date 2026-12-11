import { AccessState } from "@/components/shared/access-state"
import { AdminWorkspace } from "@/components/admin/admin-workspace"
import { getAdminContext } from "@/lib/server-auth"

export default async function AdminPage() {
  const context = await getAdminContext()
  if ("error" in context) return <AccessState title="Acesso de administrador necessário" message={context.error ?? "É necessário acesso de administrador."} />

  return (
    <AdminWorkspace
      identity={{
        userId: context.user.id,
        organizationId: context.organizationId,
        fullName: context.fullName,
        email: context.email,
        organizationName: context.organizationName,
        resendWebhookConfigured: Boolean(process.env.RESEND_WEBHOOK_SECRET),
      }}
    />
  )
}

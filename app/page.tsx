import { redirect } from "next/navigation"
import { AccessState } from "@/components/shared/access-state"
import { LoginScreen } from "@/components/login-screen"
import { getPlatformAdminStatus, getWorkspaceContext } from "@/lib/server-auth"

export default async function Home() {
  const context = await getWorkspaceContext()
  if (context.error) return <AccessState title="Espaço de trabalho indisponível" message={context.error} />

  if (!context.user) return <LoginScreen />

  const platformAdmin = await getPlatformAdminStatus(context.user.id)
  if (platformAdmin.error) return <AccessState title="Acesso à plataforma indisponível" message={platformAdmin.error} />
  if (platformAdmin.isPlatformAdmin) redirect("/platform/setup")

  if (!context.membership) {
    return <AccessState title="Acesso ao espaço de trabalho pendente" message="A sua conta não está associada a uma organização. Contacte o administrador da sua organização." />
  }

  if (context.membership.role === "admin") redirect("/admin")
  if (context.membership.role === "user") redirect("/mail")
  return <AccessState title="Acesso negado" message="Esta conta não tem um perfil de acesso na aplicação." />
}

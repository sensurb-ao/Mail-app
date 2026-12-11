import { redirect } from "next/navigation"
import { AccessState } from "@/components/shared/access-state"
import { getPlatformAdminStatus, getUserMailboxContext, getWorkspaceContext } from "@/lib/server-auth"

export default async function MailRouteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const context = await getWorkspaceContext()
  if (!context.user) redirect("/")
  if (context.error) return <AccessState title="Espaço de trabalho indisponível" message={context.error} />
  const platformAdmin = await getPlatformAdminStatus(context.user.id)
  if (platformAdmin.error) return <AccessState title="Acesso à plataforma indisponível" message={platformAdmin.error} />
  if (platformAdmin.isPlatformAdmin) redirect("/platform/setup")
  if (!context.membership) return <AccessState title="Acesso ao espaço de trabalho pendente" message="A sua conta não está associada a uma organização. Contacte o administrador da sua organização." />
  if (context.membership.role !== "user") {
    if (context.membership.role === "admin") redirect("/admin")
    return <AccessState title="Acesso negado" message="Esta conta não tem acesso à caixa de e-mail." />
  }

  const mailboxContext = await getUserMailboxContext()
  if ("error" in mailboxContext) {
    const title = mailboxContext.status === 404 ? "Caixa de e-mail não atribuída" : "Acesso à caixa de e-mail indisponível"
    return <AccessState title={title} message={mailboxContext.error ?? "Mailbox access is unavailable."} />
  }
  return children
}

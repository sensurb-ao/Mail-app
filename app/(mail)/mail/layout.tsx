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

  const mailboxContext = await getUserMailboxContext()
  if ("error" in mailboxContext) {
    if (context.membership.role === "admin" && mailboxContext.status === 404) {
      return (
        <AccessState
          title="Sem caixa de e-mail atribuída"
          message="A sua conta de administrador ainda não tem uma caixa de e-mail. Atribua um endereço em Administração para usar também o correio."
          primaryAction={{ label: "Voltar à Administração", href: "/admin" }}
        />
      )
    }
    if (context.membership.role !== "admin" && context.membership.role !== "user") {
      return <AccessState title="Acesso negado" message="Esta conta não tem acesso à caixa de e-mail." />
    }
    const title = mailboxContext.status === 404 ? "Caixa de e-mail não atribuída" : "Acesso à caixa de e-mail indisponível"
    return <AccessState title={title} message={mailboxContext.error ?? "O acesso à caixa de e-mail não está disponível."} />
  }
  return children
}

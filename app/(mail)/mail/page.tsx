import { AccessState } from "@/components/shared/access-state"
import { UserInbox } from "@/components/mail/user-inbox"
import { avatarPublicUrl } from "@/lib/profile-avatars"
import { getUserMailboxContext } from "@/lib/server-auth"

export default async function MailPage() {
  const context = await getUserMailboxContext()
  if ("error" in context) return <AccessState title="Acesso à caixa de e-mail indisponível" message={context.error ?? "O acesso à caixa de e-mail não está disponível."} />

  return (
    <UserInbox
      identity={{
        userId: context.user.id,
        organizationId: context.organizationId,
        fullName: context.fullName,
        email: context.email,
        organizationName: context.organizationName,
        role: (context.role === "admin" ? "admin" : "user") as "admin" | "user",
        avatarUrl: avatarPublicUrl(context.avatarPath),
      }}
      mailbox={context.mailbox}
    />
  )
}

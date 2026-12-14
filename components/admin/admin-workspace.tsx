"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { Drawer } from "@/components/shared/drawer"
import { ToastRegion, useToast } from "@/components/shared/toast"
import { AdminLayout } from "./admin-layout"
import { InviteForm, MailboxForm, MemberForm } from "./admin-drawers"
import { ActivitySection, MailboxesSection, OverviewSection, PeopleSection, SettingsSection } from "./admin-sections"
import type { AdminIdentity, AdminOverview, AdminSection, DrawerState } from "./admin-types"

export type { AdminIdentity, AdminOverview } from "./admin-types"

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Não foi possível carregar os dados da organização.")
  return data as AdminOverview
}

async function request(method: string, url: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || "O pedido falhou.")
  return result
}

const sectionCopy: Record<AdminSection, string> = {
  "Visão geral": "Estado da organização num relance. O conteúdo das mensagens nunca é incluído.",
  "Pessoas": "Convide pessoas, atribua endereços e gira acessos.",
  "Endereços": "Endereços de e-mail da organização e a quem pertencem.",
  "Actividade": "Eventos administrativos registados para esta organização.",
  "Definições": "Detalhes da organização e estado do correio.",
}

export function AdminWorkspace({ identity }: { identity: AdminIdentity }) {
  const router = useRouter()
  const { data, error, isLoading, mutate } = useSWR<AdminOverview>("/api/admin/overview", fetcher, { revalidateOnFocus: true, revalidateOnReconnect: true })
  const [section, setSection] = useState<AdminSection>("Visão geral")
  const [drawer, setDrawerState] = useState<DrawerState>(null)
  const [drawerError, setDrawerError] = useState("")
  const [busy, setBusy] = useState(false)
  const { toast, show, dismiss } = useToast()

  function setDrawer(next: DrawerState) {
    setDrawerError("")
    setDrawerState(next)
  }

  async function run(task: () => Promise<string | void>, options: { fromDrawer?: boolean } = {}) {
    setBusy(true)
    setDrawerError("")
    try {
      const message = await task()
      if (options.fromDrawer) setDrawerState(null)
      if (message) show({ tone: "success", message })
      await mutate()
      return true
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "O pedido falhou."
      if (options.fromDrawer) setDrawerError(message)
      else show({ tone: "error", message })
      return false
    } finally {
      setBusy(false)
    }
  }

  const invite = (payload: Record<string, string>) => run(async () => {
    const result = await request("POST", "/api/admin/invitations", payload)
    setSection("Pessoas")
    return result.mailbox ? `Convite enviado a ${payload.fullName} com o endereço ${result.mailbox}.` : `Convite de administrador enviado a ${payload.fullName}.`
  }, { fromDrawer: true })

  const createMailbox = (payload: Record<string, string>) => run(async () => {
    const result = await request("POST", "/api/admin/mailboxes", payload)
    setSection("Endereços")
    show({ tone: "success", message: `Endereço ${result.mailbox.email} criado.`, action: { label: "Atribuir a alguém", onClick: () => setDrawer({ kind: "invite", mailboxId: result.mailbox.id }) } })
  }, { fromDrawer: true })

  const updateMember = (memberId: string) => (payload: Record<string, string>) => run(async () => {
    const result = await request("PATCH", `/api/admin/members/${memberId}`, { ...payload, action: "update" })
    return result.emailChanged ? "Membro actualizado. O novo e-mail poderá precisar de confirmação." : "Dados do membro actualizados."
  }, { fromDrawer: true })

  function memberAction(memberId: string, name: string, action: "suspend" | "restore" | "reset" | "remove") {
    if (action === "suspend" && !window.confirm(`Suspender o acesso de ${name}? A pessoa deixa de conseguir entrar.`)) return
    if (action === "remove" && !window.confirm(`Remover a conta de ${name}? O endereço atribuído fica disponível e a conta é apagada caso não pertença a outra organização.`)) return
    void run(async () => {
      if (action === "remove") {
        await request("DELETE", `/api/admin/members/${memberId}`)
        return `Conta de ${name} removida.`
      }
      await request("PATCH", `/api/admin/members/${memberId}`, { action })
      return action === "reset" ? `Ligação de nova palavra-passe enviada a ${name}.` : action === "suspend" ? `Acesso de ${name} suspenso.` : `Acesso de ${name} restaurado.`
    }, { fromDrawer: true })
  }

  function revokeInvitation(id: string, name: string) {
    if (!window.confirm(`Cancelar o convite de ${name}? A ligação enviada deixa de funcionar.`)) return
    void run(async () => {
      await request("DELETE", `/api/admin/invitations?id=${encodeURIComponent(id)}`)
      return `Convite de ${name} cancelado.`
    })
  }

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get("name") ?? "")
    void run(async () => {
      await request("POST", "/api/admin/settings", { name })
      router.refresh()
      return "Nome da organização actualizado."
    })
  }

  const refreshDomain = () => void run(async () => {
    const result = await request("POST", "/api/admin/domains")
    return result.domain.status === "verified" ? `@${result.domain.domain} está pronto.` : `@${result.domain.domain} ainda aguarda verificação no Resend.`
  })

  async function signOut() {
    await fetch("/auth/signout", { method: "POST" })
    window.location.assign("/")
  }

  const member = drawer?.kind === "member" ? data?.members.find((item) => item.id === drawer.memberId) : undefined
  const counts = data ? { "Pessoas": data.members.length + data.invitations.length, "Endereços": data.mailboxes.length } : {}
  const firstName = identity.fullName.split(/\s+/)[0]

  return (
    <AdminLayout identity={identity} section={section} counts={counts} onSectionChange={setSection} onInvite={() => setDrawer({ kind: "invite" })} onSignOut={signOut}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{identity.organizationName}</p>
          <h1>{section === "Visão geral" ? `Olá, ${firstName}` : section}</h1>
          <p className="muted">{sectionCopy[section]}</p>
        </div>
      </div>

      {error && <p className="inline-error" role="alert">{error.message} <button type="button" className="link-action" onClick={() => mutate()}>Tentar novamente</button></p>}
      {isLoading && <div className="skeleton-stack" aria-label="A carregar"><div /><div /><div /></div>}

      {data && section === "Visão geral" && <OverviewSection data={data} identity={identity} onNavigate={setSection} onOpen={setDrawer} />}
      {data && section === "Pessoas" && <PeopleSection data={data} identity={identity} busy={busy} onOpen={setDrawer} onRevoke={revokeInvitation} />}
      {data && section === "Endereços" && <MailboxesSection data={data} onOpen={setDrawer} />}
      {data && section === "Actividade" && <ActivitySection data={data} />}
      {data && section === "Definições" && <SettingsSection data={data} identity={identity} busy={busy} onSaveName={saveName} onRefreshDomain={refreshDomain} />}

      {data && (
        <>
          <Drawer open={drawer?.kind === "invite"} title="Convidar pessoa" description="Crie o acesso e o endereço de e-mail num só passo." error={drawerError} onClose={() => setDrawer(null)}>
            {drawer?.kind === "invite" && <InviteForm key={drawer.mailboxId ?? "new"} data={data} presetMailboxId={drawer.mailboxId} busy={busy} onSubmit={invite} onCancel={() => setDrawer(null)} />}
          </Drawer>
          <Drawer open={drawer?.kind === "mailbox"} title="Novo endereço" description="Para uma pessoa ou para uma equipa." error={drawerError} onClose={() => setDrawer(null)}>
            {drawer?.kind === "mailbox" && <MailboxForm data={data} busy={busy} onSubmit={createMailbox} onCancel={() => setDrawer(null)} />}
          </Drawer>
          <Drawer open={Boolean(member)} title={member?.full_name ?? "Membro"} description={member?.personal_email} error={drawerError} onClose={() => setDrawer(null)}>
            {member && (
              <MemberForm
                key={member.id}
                data={data}
                member={member}
                isSelf={member.user_id === identity.userId}
                busy={busy}
                onSubmit={updateMember(member.id)}
                onAction={(action) => memberAction(member.id, member.full_name, action)}
                onCancel={() => setDrawer(null)}
              />
            )}
          </Drawer>
        </>
      )}
      <ToastRegion toast={toast} onDismiss={dismiss} />
    </AdminLayout>
  )
}

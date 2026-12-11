"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { LocalTime } from "@/components/shared/local-time"

type PlatformOrganization = {
  id: string
  name: string
  createdAt: string
  members: number
  admins: number
  domains: number
  verificadosDomains: number
  mailboxes: number
  atribuídasMailboxes: number
}

type PlatformOverview = { organizations: PlatformOrganization[] }

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Não foi possível carregar as organizações.")
  return data as PlatformOverview
}

export function PlatformProvisioner() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState("")
  const { data, error, isLoading, mutate } = useSWR<PlatformOverview>("/api/platform/organizations", fetcher)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const payload = Object.fromEntries(new FormData(form).entries())
    setPending(true)
    setNotice("")
    try {
      const response = await fetch("/api/platform/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Falha ao criar a organização.")
      form.reset()
      setNotice("Organização criada. O convite de administrador foi enviado para o e-mail pessoal indicado.")
      await mutate()
      router.refresh()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Falha ao criar a organização.")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="platform-shell platform-workspace">
      <header className="platform-topbar">
        <div className="platform-brand">
          <img className="brand-mark" src="/pinpoint-icon.png" alt="Pinpoint" width={30} height={30} />
          <span>mailroom</span>
          <span className="brand-module">Platform</span>
        </div>
        <div className="org-switcher">Provisioning</div>
        <div className="platform-user">
          <span>Super Admin</span>
          <form action="/auth/signout?next=/platform/login" method="post">
            <button className="quiet-button" type="submit">Terminar sessão</button>
          </form>
        </div>
      </header>

      <section className="platform-content">
        <div className="page-heading">
          <div>
            <p className="eyebrow">PLATAFORMA / PROVISIONAMENTO</p>
            <h1>Organizações</h1>
            <p className="muted">Provisione organizações e acompanhe o estado operacional. O conteúdo das mensagens nunca está disponível aqui.</p>
          </div>
        </div>

        <section className="panel">
          <div className="panel-head"><div><h2>Registar uma organização</h2><p>Cria a organização e convida o primeiro administrador. Os domínios e as caixas de e-mail são configurados depois, dentro da organização.</p></div></div>
          <form className="form-row" onSubmit={submit}>
            <label className="field">Nome da organização<input name="organizationName" placeholder="Nome da organização" minLength={2} maxLength={120} required /></label>
            <label className="field">Nome do administrador<input name="fullName" placeholder="Nome completo" minLength={2} maxLength={120} required /></label>
            <label className="field">E-mail pessoal do administrador<input name="personalEmail" type="email" placeholder="nome@exemplo.com" autoComplete="email" required /></label>
            <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "A criar…" : "Criar organização"}</button>
          </form>
          {notice && <p className="inline-notice" role="status">{notice}</p>}
          <p className="field-help">As ligações de convite são de uso único e expiram após 72 horas.</p>
        </section>

        <section className="panel">
          <div className="panel-head"><div><h2>Organizações provisionadas</h2><p>Apenas metadados — pessoas, domínios e endereços reportados por cada organização.</p></div><span className="count-chip">{data?.organizations.length ?? 0}</span></div>
          {error && <p className="inline-error" role="alert">{error.message}</p>}
          {isLoading && <p className="muted">A carregar organizações…</p>}
          {data && <div className="data-table platform-table" role="table">
            <div className="table-head" role="row">
              <span role="columnheader">Organização</span>
              <span role="columnheader">Pessoas</span>
              <span role="columnheader">Domínios</span>
              <span role="columnheader">Caixas de e-mail</span>
              <span role="columnheader">Criada em</span>
            </div>
            {data.organizations.map((organization) => (
              <div className="table-row" role="row" key={organization.id}>
                <span className="cell-primary" data-label="Organização">{organization.name}<small>{organization.admins} administrador{organization.admins === 1 ? "" : "s"}</small></span>
                <span data-label="Pessoas">{organization.members}</span>
                <span data-label="Domínios">{organization.verificadosDomains} / {organization.domains} verificados</span>
                <span data-label="Caixas de e-mail">{organization.atribuídasMailboxes} / {organization.mailboxes} atribuídas</span>
                <span data-label="Criada em"><LocalTime value={organization.createdAt} format="date" /></span>
              </div>
            ))}
            {!data.organizations.length && <p className="empty-row">Ainda não existem organizações provisionadas.</p>}
          </div>}
        </section>
      </section>
    </main>
  )
}

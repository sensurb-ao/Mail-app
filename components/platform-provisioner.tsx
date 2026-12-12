"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { Building2, Globe, LogOut, Plus } from "lucide-react"
import { LocalTime } from "@/components/shared/local-time"
import { Drawer } from "@/components/shared/drawer"
import { ToastRegion, useToast } from "@/components/shared/toast"
import type { PlatformOrganization } from "@/app/api/platform/organizations/route"

type PlatformOverview = { organizations: PlatformOrganization[] }

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Não foi possível carregar as organizações.")
  return data as PlatformOverview
}

export function PlatformProvisioner({ domainName }: { domainName: string | null }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState("")
  const { toast, show, dismiss } = useToast()
  const { data, error, isLoading, mutate } = useSWR<PlatformOverview>("/api/platform/organizations", fetcher)

  function openDrawer() {
    setFormError("")
    setOpen(true)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries())
    setPending(true)
    setFormError("")
    try {
      const response = await fetch("/api/platform/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Falha ao criar a organização.")
      setOpen(false)
      show({ tone: "success", message: `${payload.organizationName} criada. Convite enviado para ${payload.personalEmail}.` })
      await mutate()
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Falha ao criar a organização.")
    } finally {
      setPending(false)
    }
  }

  const organizations = data?.organizations ?? []

  return (
    <main className="platform-shell platform-workspace">
      <header className="platform-topbar">
        <div className="platform-brand">
          <img className="brand-symbol" src="/brand/pinpoint-simbolo-jade.svg" alt="PinPoint" width={19} height={26} />
          <span className="brand-wordmark">PinPoint</span>
          <span className="brand-module">Plataforma</span>
        </div>
        <div className="platform-user">
          <span className="user-avatar">SA</span>
          <span>Super admin</span>
          <form action="/auth/signout?next=/platform/login" method="post">
            <button className="quiet-button" type="submit" aria-label="Terminar sessão" title="Terminar sessão"><LogOut aria-hidden="true" /><span>Sair</span></button>
          </form>
        </div>
      </header>

      <section className="platform-content platform-narrow">
        <div className="page-heading page-heading-row">
          <div>
            <p className="eyebrow">PLATAFORMA</p>
            <h1>Organizações</h1>
            <p className="muted">Crie organizações e convide o primeiro administrador. O conteúdo das mensagens nunca está disponível aqui.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openDrawer}><Plus aria-hidden="true" />Nova organização</button>
        </div>

        <div className="domain-card platform-domain">
          <span className="domain-icon"><Globe aria-hidden="true" /></span>
          <div>
            <strong>@{domainName ?? "domínio não configurado"}</strong>
            <small>{domainName ? "Domínio partilhado por todas as organizações. Os administradores não precisam de configurar DNS." : "Defina RESEND_EMAIL_DOMAIN no ambiente."}</small>
          </div>
        </div>

        <section className="panel">
          <div className="panel-head"><div><h2>Organizações</h2><p>Apenas metadados: pessoas e endereços de cada organização.</p></div><span className="count-chip">{organizations.length}</span></div>
          {error && <p className="inline-error" role="alert">{error.message}</p>}
          {isLoading && <div className="skeleton-stack"><div /></div>}
          {data && !organizations.length && (
            <div className="empty-state">
              <span className="empty-icon"><Building2 aria-hidden="true" /></span>
              <strong>Ainda não há organizações</strong>
              <p>Crie a primeira organização. O administrador recebe um convite para definir a palavra-passe.</p>
              <button type="button" className="btn btn-primary" onClick={openDrawer}>Nova organização</button>
            </div>
          )}
          {organizations.length > 0 && (
            <div className="data-table platform-table" role="table">
              <div className="table-head" role="row">
                <span role="columnheader">Organização</span>
                <span role="columnheader">Pessoas</span>
                <span role="columnheader">Endereços</span>
                <span role="columnheader">Criada em</span>
              </div>
              {organizations.map((organization) => (
                <div className="table-row" role="row" key={organization.id}>
                  <span className="cell-person" data-label="Organização"><span className="user-avatar small-avatar">{organization.name.slice(0, 1).toUpperCase()}</span><span className="cell-primary">{organization.name}<small>{organization.admins} administrador{organization.admins === 1 ? "" : "es"}</small></span></span>
                  <span data-label="Pessoas">{organization.members}</span>
                  <span data-label="Endereços">{organization.mailboxes}<small>{organization.assignedMailboxes} atribuído{organization.assignedMailboxes === 1 ? "" : "s"}</small></span>
                  <span data-label="Criada em"><LocalTime value={organization.createdAt} format="date" /></span>
                </div>
              ))}
            </div>
          )}
        </section>
      </section>

      <Drawer open={open} title="Nova organização" description="Cria a organização e convida o primeiro administrador." error={formError} onClose={() => setOpen(false)}>
        {open && (
          <form className="drawer-form" onSubmit={submit}>
            <div className="drawer-body">
              <label className="field">Nome da organização<input name="organizationName" placeholder="Ex.: Pinpoint Angola" minLength={2} maxLength={120} autoFocus required /></label>
              <label className="field">Nome do administrador<input name="fullName" placeholder="Nome completo" minLength={2} maxLength={120} required /></label>
              <label className="field">E-mail pessoal do administrador
                <input name="personalEmail" type="email" placeholder="nome@exemplo.com" autoComplete="off" required />
                <span className="field-help">O convite é de uso único e expira em 72 horas.</span>
              </label>
            </div>
            <footer className="drawer-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "A criar…" : "Criar e enviar convite"}</button>
            </footer>
          </form>
        )}
      </Drawer>
      <ToastRegion toast={toast} onDismiss={dismiss} />
    </main>
  )
}

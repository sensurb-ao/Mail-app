"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { Building2, CheckCircle2, Globe, LogOut, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react"
import { LocalTime } from "@/components/shared/local-time"
import { Drawer } from "@/components/shared/drawer"
import { ToastRegion, useToast } from "@/components/shared/toast"
import type { PlatformOrganization } from "@/app/api/platform/organizations/route"

type PlatformOverview = { organizations: PlatformOrganization[] }
type DomainRecord = { record: string; type: string; name: string; value: string; status?: string; priority?: number }
type PlatformDomain = { id: string; name: string; status: string; region: string; created_at: string; records: DomainRecord[] }
type DomainsPayload = { defaultDomain: string | null; domains: PlatformDomain[]; error?: string }

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Não foi possível carregar os dados.")
  return data as PlatformOverview
}
const domainFetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Não foi possível carregar os domínios.")
  return data as DomainsPayload
}

export function PlatformProvisioner({ domainName }: { domainName: string | null }) {
  const [open, setOpen] = useState(false)
  const [domainOpen, setDomainOpen] = useState(false)
  const [assignOrg, setAssignOrg] = useState<PlatformOrganization | null>(null)
  const [pending, setPending] = useState(false)
  const [domainPending, setDomainPending] = useState<string | null>(null)
  const [orgPending, setOrgPending] = useState<string | null>(null)
  const [formError, setFormError] = useState("")
  const [domainError, setDomainError] = useState("")
  const [assignError, setAssignError] = useState("")
  const { toast, show, dismiss } = useToast()
  const { data, error, isLoading, mutate } = useSWR<PlatformOverview>("/api/platform/organizations", fetcher)
  const { data: domainsData, error: domainsError, mutate: mutateDomains, isLoading: domainsLoading } = useSWR<DomainsPayload>("/api/platform/domains", domainFetcher)

  function openDrawer() { setFormError(""); setOpen(true) }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries())
    setPending(true)
    setFormError("")
    try {
      const response = await fetch("/api/platform/organizations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Falha ao criar a organização.")
      setOpen(false)
      show({ tone: "success", message: String(payload.organizationName) + " criada. Convite enviado para " + String(payload.personalEmail) + "." })
      await mutate()
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Falha ao criar a organização.")
    } finally { setPending(false) }
  }

  async function domainAction(body: Record<string, unknown>, success: string) {
    const key = String(body.action) + String(body.domain || "")
    setDomainPending(key)
    setDomainError("")
    try {
      const response = await fetch("/api/platform/domains", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Não foi possível concluir a acção.")
      show({ tone: "success", message: success })
      await mutateDomains()
      return result
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Não foi possível concluir a acção."
      setDomainError(message)
      show({ tone: "error", message })
      return null
    } finally { setDomainPending(null) }
  }

  async function addDomain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const payload = Object.fromEntries(new FormData(form).entries())
    const result = await domainAction({ action: "add", domain: payload.domain, region: payload.region, setDefault: payload.setDefault === "1" }, "Domínio " + String(payload.domain) + " adicionado.")
    if (result) form.reset()
  }

  async function removeOrganization(organization: PlatformOrganization) {
    if (!window.confirm(`Remover "${organization.name}"? Isto apaga a organização e os seus dados de correio/metadados.`)) return
    setOrgPending("delete:" + organization.id)
    try {
      const response = await fetch(`/api/platform/organizations/${organization.id}`, { method: "DELETE" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Não foi possível remover a organização.")
      show({ tone: "success", message: `${organization.name} removida.` })
      await mutate()
    } catch (cause) {
      show({ tone: "error", message: cause instanceof Error ? cause.message : "Não foi possível remover a organização." })
    } finally {
      setOrgPending(null)
    }
  }

  async function assignDomain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!assignOrg) return
    const domain = String(new FormData(event.currentTarget).get("domain") || "")
    setOrgPending("assign:" + assignOrg.id)
    setAssignError("")
    try {
      const response = await fetch(`/api/platform/organizations/${assignOrg.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Não foi possível atribuir o domínio.")
      show({ tone: "success", message: `Domínio ${domain} atribuído a ${assignOrg.name}.` })
      setAssignOrg(null)
      await Promise.all([mutate(), mutateDomains()])
    } catch (cause) {
      setAssignError(cause instanceof Error ? cause.message : "Não foi possível atribuir o domínio.")
    } finally {
      setOrgPending(null)
    }
  }

  const organizations = data?.organizations ?? []
  const defaultDomain = domainsData?.defaultDomain ?? domainName
  const domains = domainsData?.domains ?? []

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
            <strong>@{defaultDomain ?? "domínio não configurado"}</strong>
            <small>{defaultDomain ? "Domínio predefinido para as organizações. Pode adicionar e trocar domínios sem alterar código." : "Adicione um domínio no Resend e defina-o como predefinido."}</small>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => setDomainOpen(true)}>Gerir domínios</button>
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
                <span role="columnheader">Acções</span>
              </div>
              {organizations.map((organization) => {
                const deleting = orgPending === "delete:" + organization.id
                return (
                  <div className="table-row" role="row" key={organization.id}>
                    <span className="cell-person" data-label="Organização"><span className="user-avatar small-avatar">{organization.name.slice(0, 1).toUpperCase()}</span><span className="cell-primary">{organization.name}<small>{organization.admins} administrador{organization.admins === 1 ? "" : "es"}</small></span></span>
                    <span data-label="Pessoas">{organization.members}</span>
                    <span data-label="Endereços">{organization.mailboxes}<small>{organization.assignedMailboxes} atribuído{organization.assignedMailboxes === 1 ? "" : "s"}</small></span>
                    <span data-label="Criada em"><LocalTime value={organization.createdAt} format="date" /></span>
                    <span data-label="Acções" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button type="button" className="btn btn-secondary" onClick={() => { setAssignError(""); setAssignOrg(organization) }} disabled={orgPending !== null}>Domínio</button>
                      <button type="button" className="btn btn-secondary" onClick={() => removeOrganization(organization)} disabled={orgPending !== null} aria-label={`Remover ${organization.name}`}>
                        <Trash2 aria-hidden="true" /> {deleting ? "A remover…" : "Remover"}
                      </button>
                    </span>
                  </div>
                )
              })}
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

      <Drawer open={Boolean(assignOrg)} title="Atribuir domínio" description={assignOrg ? `Escolha o domínio para ${assignOrg.name}. Os endereços existentes serão migrados quando possível.` : ""} error={assignError} onClose={() => setAssignOrg(null)}>
        {assignOrg && (
          <form className="drawer-form" onSubmit={assignDomain}>
            <div className="drawer-body">
              <label className="field">Domínio
                <select name="domain" defaultValue={defaultDomain ?? ""} required>
                  <option value="" disabled>Seleccionar domínio</option>
                  {domains.map((domain) => (
                    <option key={domain.id} value={domain.name}>{domain.name}{domain.name === defaultDomain ? " (predefinido)" : ""}</option>
                  ))}
                </select>
                <span className="field-help">O domínio deve existir na conta Resend. Se houver conflito de endereços, a migração é interrompida com erro.</span>
              </label>
            </div>
            <footer className="drawer-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setAssignOrg(null)}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={orgPending !== null}>{orgPending?.startsWith("assign:") ? "A atribuir…" : "Atribuir domínio"}</button>
            </footer>
          </form>
        )}
      </Drawer>

      <Drawer open={domainOpen} title="Domínios da plataforma" description="Adicione domínios no Resend e escolha qual é usado por predefinição nas novas organizações." error={domainError || (domainsError?.message ?? "")} onClose={() => setDomainOpen(false)}>
        {domainOpen && (
          <div className="drawer-form">
            <div className="drawer-body">
              <form className="field" onSubmit={addDomain}>
                <label className="field">Adicionar domínio
                  <input name="domain" placeholder="exemplo.ao" autoComplete="off" required />
                </label>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <select name="region" defaultValue="us-east-1" style={{ maxWidth: 220 }}>
                    <option value="us-east-1">us-east-1</option>
                    <option value="eu-west-1">eu-west-1</option>
                  </select>
                  <label style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                    <input type="checkbox" name="setDefault" value="1" /> Definir como predefinido
                  </label>
                  <button type="submit" className="btn btn-primary" disabled={domainPending !== null}>{domainPending?.startsWith("add") ? "A adicionar…" : "Adicionar"}</button>
                </div>
                <span className="field-help">Depois de adicionar, configure os registos DNS indicados pelo Resend e clique em “Verificar”.</span>
              </form>

              <section className="drawer-section">
                <h3>Domínios configurados</h3>
                {domainsLoading && <p className="drawer-note">A carregar domínios…</p>}
                {!domainsLoading && !domains.length && <p className="drawer-note">Nenhum domínio encontrado na conta Resend.</p>}
                <div style={{ display: "grid", gap: 10 }}>
                  {domains.map((domain) => {
                    const isDefault = defaultDomain?.toLowerCase() === domain.name.toLowerCase()
                    const verifying = domainPending === "verify" + domain.name
                    const settingDefault = domainPending === "set-default" + domain.name
                    return (
                      <div key={domain.id} className="domain-card" style={{ alignItems: "flex-start" }}>
                        <span className="domain-icon">{domain.status === "verified" ? <CheckCircle2 aria-hidden="true" /> : <Globe aria-hidden="true" />}</span>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <strong style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                            {domain.name}
                            {isDefault && <span className="count-chip">Predefinido</span>}
                          </strong>
                          <small>Estado: {domain.status}{domain.region ? " · " + domain.region : ""}</small>
                          {domain.records.length > 0 && domain.status !== "verified" && (
                            <details style={{ marginTop: 8 }}>
                              <summary style={{ cursor: "pointer", fontSize: 12, color: "var(--muted)" }}>Ver registos DNS</summary>
                              <div style={{ display: "grid", gap: 6, marginTop: 8, fontSize: 12 }}>
                                {domain.records.map((record, index) => (
                                  <div key={record.type + "-" + record.name + "-" + index} style={{ padding: 8, border: "1px solid var(--line-soft)", borderRadius: 10, overflowWrap: "anywhere" }}>
                                    <strong>{record.type}</strong> {record.name} {"->"} {record.value} {record.status ? "(" + record.status + ")" : ""}
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button type="button" className="btn btn-secondary" disabled={domainPending !== null} onClick={() => domainAction({ action: "verify", domain: domain.name }, "Verificação solicitada para " + domain.name + ".")}>
                            <RefreshCw aria-hidden="true" /> {verifying ? "A verificar…" : "Verificar"}
                          </button>
                          <button type="button" className="btn btn-primary" disabled={domainPending !== null || isDefault} onClick={() => domainAction({ action: "set-default", domain: domain.name }, domain.name + " definido como domínio predefinido.")}>
                            <ShieldCheck aria-hidden="true" /> {settingDefault ? "A guardar…" : isDefault ? "Predefinido" : "Usar por predefinição"}
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            </div>
            <footer className="drawer-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setDomainOpen(false)}>Fechar</button>
            </footer>
          </div>
        )}
      </Drawer>
      <ToastRegion toast={toast} onDismiss={dismiss} />
    </main>
  )
}

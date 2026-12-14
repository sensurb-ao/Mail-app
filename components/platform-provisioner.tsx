"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import {
  AtSign,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCircle2,
  Users,
} from "lucide-react"
import { LocalTime } from "@/components/shared/local-time"
import { Drawer } from "@/components/shared/drawer"
import { ToastRegion, useToast } from "@/components/shared/toast"
import {
  PlatformAccountSection,
  PlatformUserDetailsDrawer,
  PlatformUsersSection,
} from "@/components/platform/platform-users-view"
import {
  platformUserInitials,
  type PlatformUser,
  type PlatformUsersPayload,
} from "@/lib/platform-users"
import type { PlatformOrganization } from "@/app/api/platform/organizations/route"

type PlatformOverview = { organizations: PlatformOrganization[] }
type DomainRecord = { record: string; type: string; name: string; value: string; status?: string; priority?: number }
type PlatformDomain = { id: string; name: string; status: string; region: string; created_at: string; records: DomainRecord[] }
type DomainsPayload = { defaultDomain: string | null; domains: PlatformDomain[]; error?: string }
type PlatformSection = "Organizações" | "Utilizadores" | "Minha conta"

const SECTIONS: ReadonlyArray<{ id: PlatformSection; icon: typeof Building2 }> = [
  { id: "Organizações", icon: Building2 },
  { id: "Utilizadores", icon: Users },
  { id: "Minha conta", icon: UserCircle2 },
]

const sectionCopy: Record<PlatformSection, string> = {
  "Organizações": "Crie organizações, gira domínios e acompanhe metadados operacionais. O conteúdo das mensagens nunca está disponível aqui.",
  "Utilizadores": "Consulte os dados base de todos os utilizadores registados na plataforma e convites pendentes.",
  "Minha conta": "Consulte e actualize os dados da sua conta de super administrador.",
}

const fetcher = async <T,>(url: string, fallback: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || fallback)
  return data as T
}

export function PlatformProvisioner({
  domainName,
  initialAccount,
}: {
  domainName: string | null
  initialAccount: PlatformUser
}) {
  const [section, setSection] = useState<PlatformSection>("Organizações")
  const [organizationFilter, setOrganizationFilter] = useState("all")
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [domainOpen, setDomainOpen] = useState(false)
  const [assignOrg, setAssignOrg] = useState<PlatformOrganization | null>(null)
  const [pending, setPending] = useState(false)
  const [accountPending, setAccountPending] = useState(false)
  const [userPending, setUserPending] = useState<string | null>(null)
  const [domainPending, setDomainPending] = useState<string | null>(null)
  const [orgPending, setOrgPending] = useState<string | null>(null)
  const [formError, setFormError] = useState("")
  const [domainError, setDomainError] = useState("")
  const [assignError, setAssignError] = useState("")
  const { toast, show, dismiss } = useToast()

  const { data, error, isLoading, mutate } = useSWR<PlatformOverview>(
    "/api/platform/organizations",
    (url: string) => fetcher<PlatformOverview>(url, "Não foi possível carregar as organizações."),
  )
  const {
    data: usersData,
    error: usersError,
    isLoading: usersLoading,
    mutate: mutateUsers,
  } = useSWR<PlatformUsersPayload>(
    "/api/platform/users",
    (url: string) => fetcher<PlatformUsersPayload>(url, "Não foi possível carregar os utilizadores."),
  )
  const {
    data: domainsData,
    error: domainsError,
    mutate: mutateDomains,
    isLoading: domainsLoading,
  } = useSWR<DomainsPayload>(
    "/api/platform/domains",
    (url: string) => fetcher<DomainsPayload>(url, "Não foi possível carregar os domínios."),
  )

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
      show({ tone: "success", message: String(payload.organizationName) + " criada. Convite enviado para " + String(payload.personalEmail) + "." })
      await Promise.all([mutate(), mutateUsers()])
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Falha ao criar a organização.")
    } finally {
      setPending(false)
    }
  }

  async function domainAction(body: Record<string, unknown>, success: string) {
    const key = String(body.action) + String(body.domain || "")
    setDomainPending(key)
    setDomainError("")
    try {
      const response = await fetch("/api/platform/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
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
    } finally {
      setDomainPending(null)
    }
  }

  async function addDomain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const payload = Object.fromEntries(new FormData(form).entries())
    const result = await domainAction(
      { action: "add", domain: payload.domain, region: payload.region, setDefault: payload.setDefault === "1" },
      "Domínio " + String(payload.domain) + " adicionado.",
    )
    if (result) form.reset()
  }

  async function removeOrganization(organization: PlatformOrganization) {
    if (!window.confirm(`Remover "${organization.name}"? Isto apaga a organização, os seus endereços/mensagens e remove as contas dos membros associados que não pertençam a outra organização.`)) return
    setOrgPending("delete:" + organization.id)
    try {
      const response = await fetch(`/api/platform/organizations/${organization.id}`, { method: "DELETE" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Não foi possível remover a organização.")
      const deletedCount = typeof result.deletedUsersCount === "number" ? result.deletedUsersCount : 0
      const suffix = deletedCount > 0
        ? ` (${deletedCount} conta${deletedCount === 1 ? "" : "s"} associada${deletedCount === 1 ? "" : "s"} removida${deletedCount === 1 ? "" : "s"}).`
        : "."
      show({ tone: "success", message: `${organization.name} removida${suffix}` })
      if (organizationFilter === organization.id) setOrganizationFilter("all")
      await Promise.all([mutate(), mutateUsers()])
    } catch (cause) {
      show({ tone: "error", message: cause instanceof Error ? cause.message : "Não foi possível remover a organização." })
    } finally {
      setOrgPending(null)
    }
  }

  async function removeUser(user: PlatformUser) {
    const label = user.fullName ? `${user.fullName} (${user.email})` : user.email
    if (!window.confirm(`Remover permanentemente a conta de ${label}? Esta acção não pode ser desfeita.`)) return
    setUserPending(user.id)
    try {
      const response = await fetch(`/api/platform/users/${user.id}`, { method: "DELETE" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Não foi possível remover a conta.")
      if (selectedUserId === user.id) setSelectedUserId(null)
      show({ tone: "success", message: `Conta ${user.email} removida.` })
      await Promise.all([mutate(), mutateUsers()])
    } catch (cause) {
      show({ tone: "error", message: cause instanceof Error ? cause.message : "Não foi possível remover a conta." })
    } finally {
      setUserPending(null)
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
      await Promise.all([mutate(), mutateDomains(), mutateUsers()])
    } catch (cause) {
      setAssignError(cause instanceof Error ? cause.message : "Não foi possível atribuir o domínio.")
    } finally {
      setOrgPending(null)
    }
  }

  async function saveAccountName(fullName: string) {
    setAccountPending(true)
    try {
      const response = await fetch("/api/platform/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Não foi possível actualizar o nome.")
      show({ tone: "success", message: "Nome da conta actualizado." })
      await mutateUsers()
    } finally {
      setAccountPending(false)
    }
  }

  const organizations = data?.organizations ?? []
  const users = usersData?.users ?? [initialAccount]
  const invitations = usersData?.invitations ?? []
  const account = usersData?.currentUser ?? initialAccount
  const selectedUser = selectedUserId ? users.find((item) => item.id === selectedUserId) ?? null : null
  const defaultDomain = domainsData?.defaultDomain ?? domainName
  const domains = domainsData?.domains ?? []
  const totalMailboxes = organizations.reduce((sum, item) => sum + item.mailboxes, 0)
  const assignedMailboxes = organizations.reduce((sum, item) => sum + item.assignedMailboxes, 0)
  const superAdminCount = usersData?.summary.superAdmins ?? (account.isPlatformAdmin ? 1 : 0)

  const navCounts: Partial<Record<PlatformSection, number>> = {
    "Organizações": organizations.length,
    "Utilizadores": usersData ? usersData.summary.totalUsers : undefined,
  }

  return (
    <div className="platform-shell platform-workspace">
      <a className="skip-link" href="#main-content">Ir para o conteúdo principal</a>
      <header className="platform-topbar">
        <div className="platform-brand">
          <img className="brand-symbol" src="/brand/pinpoint-simbolo-jade.svg" alt="PinPoint" width={19} height={26} />
          <span className="brand-wordmark">PinPoint</span>
          <span className="brand-module">Plataforma</span>
        </div>
        <div className="platform-user">
          <button
            type="button"
            className={`platform-user-button ${section === "Minha conta" ? "active" : ""}`}
            onClick={() => setSection("Minha conta")}
            title="Ver os meus dados"
          >
            <span className="user-avatar">{platformUserInitials(account.displayName)}</span>
            <span className="user-meta">
              <strong>{account.fullName ?? "Super admin"}</strong>
              <small>{account.email}</small>
            </span>
          </button>
          <form action="/auth/signout?next=/platform/login" method="post">
            <button className="quiet-button" type="submit" aria-label="Terminar sessão" title="Terminar sessão">
              <LogOut aria-hidden="true" />
              <span>Sair</span>
            </button>
          </form>
        </div>
      </header>

      <div className="platform-layout">
        <aside className="platform-sidebar" aria-label="Administração da plataforma">
          <button type="button" className="btn btn-primary sidebar-cta" onClick={openDrawer}>
            <Plus aria-hidden="true" />Nova organização
          </button>
          <p className="sidebar-label">PLATAFORMA</p>
          <nav className="sidebar-nav">
            {SECTIONS.map(({ id, icon: Icon }) => {
              const count = navCounts[id]
              return (
                <button
                  key={id}
                  type="button"
                  className={`platform-nav-item ${section === id ? "active" : ""}`}
                  aria-current={section === id ? "page" : undefined}
                  onClick={() => setSection(id)}
                >
                  <Icon aria-hidden="true" />
                  <span>{id}</span>
                  {typeof count === "number" && count > 0 ? <span className="nav-count">{count}</span> : null}
                </button>
              )
            })}
          </nav>
        </aside>

        <main id="main-content" className="platform-content" tabIndex={-1}>
          <div className="page-heading page-heading-row">
            <div>
              <p className="eyebrow">PLATAFORMA</p>
              <h1>{section}</h1>
              <p className="muted">{sectionCopy[section]}</p>
            </div>
            {section === "Organizações" && (
              <button type="button" className="btn btn-secondary" onClick={() => setDomainOpen(true)}>
                <Globe aria-hidden="true" />Gerir domínios
              </button>
            )}
          </div>

          {section !== "Minha conta" && (
            <div className="stat-strip" role="group" aria-label="Resumo da plataforma" style={{ marginBottom: 16 }}>
              <button type="button" className="stat" onClick={() => setSection("Organizações")}>
                <span><Building2 aria-hidden="true" />Organizações</span>
                <strong>{organizations.length}</strong>
                <small>{organizations.reduce((sum, item) => sum + item.admins, 0)} administrador{organizations.reduce((sum, item) => sum + item.admins, 0) === 1 ? "" : "es"}</small>
              </button>
              <button type="button" className="stat" onClick={() => { setOrganizationFilter("all"); setSection("Utilizadores") }}>
                <span><Users aria-hidden="true" />Utilizadores</span>
                <strong>{usersData ? usersData.summary.totalUsers : "—"}</strong>
                <small>{superAdminCount} super admin{superAdminCount === 1 ? "" : "s"}</small>
              </button>
              <div className="stat">
                <span><AtSign aria-hidden="true" />Endereços</span>
                <strong>{totalMailboxes}</strong>
                <small>{assignedMailboxes} atribuído{assignedMailboxes === 1 ? "" : "s"}</small>
              </div>
              <button type="button" className="stat" onClick={() => { setOrganizationFilter("all"); setSection("Utilizadores") }}>
                <span><Clock aria-hidden="true" />Convites pendentes</span>
                <strong>{usersData ? usersData.summary.pendingInvitations : "—"}</strong>
                <small>a aguardar activação</small>
              </button>
            </div>
          )}

          {section === "Organizações" && (
            <>
              <div className="domain-card platform-domain">
                <span className="domain-icon"><Globe aria-hidden="true" /></span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong>@{defaultDomain ?? "domínio não configurado"}</strong>
                  <small>{defaultDomain ? "Domínio predefinido para as organizações. Pode adicionar e trocar domínios sem alterar código." : "Adicione um domínio no Resend e defina-o como predefinido."}</small>
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => setDomainOpen(true)}>Gerir domínios</button>
              </div>

              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Organizações</h2>
                    <p>Apenas metadados: pessoas e endereços de cada organização.</p>
                  </div>
                  <span className="count-chip">{organizations.length}</span>
                </div>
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
                      <span role="columnheader" className="cell-right">Acções</span>
                    </div>
                    {organizations.map((organization) => {
                      const deleting = orgPending === "delete:" + organization.id
                      return (
                        <div className="table-row" role="row" key={organization.id}>
                          <span className="cell-person" data-label="Organização">
                            <span className="user-avatar small-avatar">{organization.name.slice(0, 1).toUpperCase()}</span>
                            <span className="cell-primary">
                              {organization.name}
                              <small>{organization.admins} administrador{organization.admins === 1 ? "" : "es"}</small>
                            </span>
                          </span>
                          <span data-label="Pessoas">{organization.members}</span>
                          <span data-label="Endereços">
                            {organization.mailboxes}
                            <small>{organization.assignedMailboxes} atribuído{organization.assignedMailboxes === 1 ? "" : "s"}</small>
                          </span>
                          <span data-label="Criada em"><LocalTime value={organization.createdAt} format="date" /></span>
                          <span data-label="Acções" className="row-actions cell-right">
                            <button
                              type="button"
                              className="btn-small"
                              onClick={() => {
                                setOrganizationFilter(organization.id)
                                setSection("Utilizadores")
                              }}
                            >
                              Pessoas
                            </button>
                            <button
                              type="button"
                              className="btn-small"
                              onClick={() => { setAssignError(""); setAssignOrg(organization) }}
                              disabled={orgPending !== null}
                            >
                              Domínio
                            </button>
                            <button
                              type="button"
                              className="btn-small danger"
                              onClick={() => removeOrganization(organization)}
                              disabled={orgPending !== null}
                              aria-label={`Remover ${organization.name}`}
                            >
                              <Trash2 aria-hidden="true" /> {deleting ? "A remover…" : "Remover"}
                            </button>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {section === "Utilizadores" && (
            <PlatformUsersSection
              users={users}
              invitations={invitations}
              organizations={organizations}
              isLoading={usersLoading && !usersData}
              error={usersError}
              organizationFilter={organizationFilter}
              deletingUserId={userPending}
              onOrganizationFilterChange={setOrganizationFilter}
              onSelectUser={(user) => setSelectedUserId(user.id)}
              onDeleteUser={removeUser}
              onRetry={() => void mutateUsers()}
            />
          )}

          {section === "Minha conta" && (
            <PlatformAccountSection
              key={`${account.id}:${account.fullName ?? ""}`}
              account={account}
              busy={accountPending}
              onSaveFullName={saveAccountName}
            />
          )}
        </main>
      </div>

      <PlatformUserDetailsDrawer
        user={selectedUser}
        deleting={Boolean(selectedUser && userPending === selectedUser.id)}
        onClose={() => setSelectedUserId(null)}
        onOpenOwnAccount={() => {
          setSelectedUserId(null)
          setSection("Minha conta")
        }}
        onDeleteUser={removeUser}
      />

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
    </div>
  )
}

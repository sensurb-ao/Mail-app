"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { CheckCircle2, CircleAlert } from "lucide-react"
import { AdminLayout } from "./admin-layout"
import type { AdminSection } from "./admin-sidebar"
import { LocalTime } from "@/components/shared/local-time"
import { getAdminAttention } from "@/lib/admin-attention"

export type AdminIdentity = {
  userId: string
  organizationId: string
  fullName: string
  email: string
  organizationName: string
  resendWebhookConfigured: boolean
}

export type AdminOverview = {
  members: Array<{ id: string; user_id: string; full_name: string; personal_email: string; role: string; status: string; created_at: string }>
  mailboxes: Array<{ id: string; email: string; display_name: string; status: string; assigned_user_id: string | null; organization_domains?: { domain: string } | null }>
  domains: Array<{ id: string; domain: string; status: string; spf_status: string; dkim_status: string; mx_status: string; dns_records: Array<{ name?: string; record?: string; type?: string; value?: string; ttl?: string | number; status?: string }> }>
  incomingCount: number
  outgoingCount: number
  activity: Array<{ id: string; action: string; resource_type: string; created_at: string; metadata: Record<string, string> }>
}

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Não foi possível carregar os dados da organização.")
  return data as AdminOverview
}

const sectionCopy: Record<AdminSection, { eyebrow: string; description: string }> = {
  "Visão geral": { eyebrow: "VISÃO GERAL DA ORGANIZAÇÃO", description: "Uma visão única do estado da sua organização. O conteúdo das mensagens nunca é incluído." },
  "Domínios": { eyebrow: "ORGANIZAÇÃO / ENTREGA", description: "Ligue domínios e mantenha os registos DNS verificados." },
  "Endereços de e-mail": { eyebrow: "ORGANIZAÇÃO / ENDEREÇOS", description: "Crie endereços organizacionais e veja a quem estão atribuídos." },
  "Utilizadores": { eyebrow: "ORGANIZAÇÃO / PESSOAS", description: "Convide pessoas, atribua caixas de e-mail e gere acessos." },
  "Actividade": { eyebrow: "ORGANIZAÇÃO / ACTIVIDADE", description: "Eventos administrativos registados para esta organização." },
  "Definições": { eyebrow: "ORGANIZAÇÃO / DEFINIÇÕES", description: "Gerir os detalhes da sua organização." },
}

export function AdminWorkspace({ identity }: { identity: AdminIdentity }) {
  const router = useRouter()
  const { data, error, isLoading, mutate } = useSWR<AdminOverview>("/api/admin/overview", fetcher, {
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
  })
  const [section, setSection] = useState<AdminSection>("Visão geral")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>, endpoint: string) {
    event.preventDefault()
    const formElement = event.currentTarget
    setBusy(true)
    setNotice("")
    const payload = Object.fromEntries(new FormData(formElement).entries())
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "O pedido falhou.")
      setNotice("Guardado com sucesso.")
      formElement.reset()
      await mutate()
      if (endpoint.endsWith("/settings")) router.refresh()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "O pedido falhou.")
    } finally {
      setBusy(false)
    }
  }

  async function verifyDomain(id: string) {
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch(`/api/admin/domains/${id}/verify`, { method: "POST" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "A verificação de DNS falhou.")
      setNotice("Estado de DNS actualizado.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "A verificação de DNS falhou.")
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    await fetch("/auth/signout", { method: "POST" })
    router.refresh()
  }

  async function manageMember(id: string, action: "suspend" | "restore" | "reset") {
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch(`/api/admin/members/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "A acção sobre o membro falhou.")
      setNotice(action === "reset" ? "Foi enviada uma ligação de redefinição para o e-mail pessoal do membro." : "Acesso do membro actualizado.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "A acção sobre o membro falhou.")
    } finally {
      setBusy(false)
    }
  }

  async function updateMember(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries())
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch(`/api/admin/members/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, action: "update" }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "A actualização do membro falhou.")
      setNotice(result.emailChanged ? "Membro actualizado. O novo e-mail poderá precisar de confirmação." : "Dados do membro actualizados.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "A actualização do membro falhou.")
    } finally {
      setBusy(false)
    }
  }

  const heading = section === "Visão geral" ? identity.organizationName : section
  const copy = sectionCopy[section]

  return (
    <AdminLayout identity={identity} section={section} onSectionChange={setSection} onSignOut={signOut}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{heading}</h1>
          <p className="muted">{copy.description}</p>
        </div>
      </div>
      {notice && <p className="inline-notice" role="status">{notice}</p>}
      {error && <p className="inline-error" role="alert">{error.message}</p>}
      {isLoading && <p className="muted">A carregar dados da organização…</p>}

      {data && section === "Visão geral" && <Overview data={data} identity={identity} onNavigate={setSection} />}

      {data && section === "Domínios" && (
        <section className="panel">
          <div className="panel-head"><div><h2>Domínios da organização</h2><p>Os registos DNS são reportados pelo fornecedor de entrega e actualizados a pedido.</p></div></div>
          <form className="form-row form-row-inset" onSubmit={(event) => submit(event, "/api/admin/domains")}>
            <label className="field">Nome do domínio<input name="domain" placeholder="company.com" required autoComplete="url" /></label>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "A processar…" : "Adicionar domínio"}</button>
          </form>
          <div className="data-table domain-table" role="table">
            <div className="table-head" role="row"><span role="columnheader">Domínio</span><span role="columnheader">Estado</span><span role="columnheader">DNS</span><span role="columnheader" className="cell-right">Acções</span></div>
            {data.domains.map((domain) => (
              <div className="table-group" key={domain.id}>
                <div className="table-row" role="row">
                  <span className="cell-primary" data-label="Domínio">{domain.domain}</span>
                  <span data-label="Estado"><span className={`state-pill ${domain.status}`}>{domain.status}</span></span>
                  <span className="cell-muted" data-label="DNS">SPF {domain.spf_status} · DKIM {domain.dkim_status} · MX {domain.mx_status}</span>
                  <span className="row-actions cell-right">
                    <button type="button" className="btn btn-small" disabled={busy} onClick={() => verifyDomain(domain.id)}>Actualizar estado</button>
                  </span>
                </div>
                <details className="table-details">
                  <summary>Registos DNS para {domain.domain}</summary>
                  {domain.dns_records?.length ? (
                    <div className="dns-scroll"><div className="dns-table">
                      <div className="dns-head"><span>Type</span><span>Name</span><span>Value</span><span>Status</span></div>
                      {domain.dns_records.map((record, index) => (
                        <div className="dns-row" key={`${record.type}-${record.name}-${index}`}>
                          <span>{record.type || "DNS"}</span><span>{record.name || "@"}</span><code>{record.value || record.record || "—"}</code><span>{record.status || "pending"}</span>
                        </div>
                      ))}
                    </div></div>
                  ) : <p className="empty-row">As instruções de DNS aparecem depois de o domínio ser criado no fornecedor.</p>}
                  {(domain.status !== "verified" || domain.mx_status !== "verified") && <p className="inline-hint">A recepção de correio fica em pausa até o domínio e o registo MX estarem ambos verificados.</p>}
                </details>
              </div>
            ))}
            {!data.domains.length && <p className="empty-row">Ainda não existem domínios. Adicione um para começar a criar caixas de e-mail.</p>}
          </div>
        </section>
      )}

      {data && section === "Endereços de e-mail" && (
        <section className="panel">
          <div className="panel-head"><div><h2>Endereços organizacionais</h2><p>Os novos endereços só podem usar um domínio verificado.</p></div></div>
          <form className="form-row form-row-inset" onSubmit={(event) => submit(event, "/api/admin/mailboxes")}>
            <label className="field">Address<input name="localPart" placeholder="jane.doe" required /></label>
            <label className="field">Nome de apresentação<input name="displayName" placeholder="Jane Doe" required /></label>
            <label className="field">Domínio verificado
              <select name="domainId" required defaultValue="">
                <option value="" disabled>Seleccionar domínio</option>
                {data.domains.filter((domain) => domain.status === "verified").map((domain) => <option key={domain.id} value={domain.id}>{domain.domain}</option>)}
              </select>
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy || !data.domains.some((domain) => domain.status === "verified")}>{busy ? "A processar…" : "Criar endereço"}</button>
          </form>
          <div className="data-table mailbox-table" role="table">
            <div className="table-head" role="row"><span role="columnheader">Endereço</span><span role="columnheader">Nome de apresentação</span><span role="columnheader">Atribuição</span><span role="columnheader">Estado</span></div>
            {data.mailboxes.map((box) => (
              <div className="table-row" role="row" key={box.id}>
                <span className="cell-primary" data-label="Endereço">{box.email}</span>
                <span data-label="Nome de apresentação">{box.display_name}<small>{box.organization_domains?.domain}</small></span>
                <span data-label="Atribuição">{box.assigned_user_id ? "Atribuído" : "Disponível"}</span>
                <span data-label="Estado"><span className={`state-pill ${box.status}`}>{box.status}</span></span>
              </div>
            ))}
            {!data.mailboxes.length && <p className="empty-row">Ainda não existem endereços criados.</p>}
          </div>
        </section>
      )}

      {data && section === "Utilizadores" && (
        <section className="panel">
          <div className="panel-head"><div><h2>Pessoas</h2><p>As ligações de convite são de uso único e expiram após 72 horas.</p></div></div>
          <form className="form-row form-row-inset" onSubmit={(event) => submit(event, "/api/admin/invitations")}>
            <label className="field">Nome completo<input name="fullName" required /></label>
            <label className="field">E-mail pessoal<input name="personalEmail" type="email" required /></label>
            <label className="field">Caixa de e-mail
              <select name="mailboxId" defaultValue="">
                <option value="">Sem caixa de e-mail</option>
                {data.mailboxes.filter((box) => !box.assigned_user_id && box.status === "active").map((box) => <option key={box.id} value={box.id}>{box.email}</option>)}
              </select>
            </label>
            <label className="field">Função
              <select name="role" defaultValue="user"><option value="user">Utilizador</option><option value="admin">Administrador</option></select>
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "A enviar…" : "Enviar convite"}</button>
          </form>
          <div className="data-table people-table" role="table">
            <div className="table-head" role="row"><span role="columnheader">Pessoa</span><span role="columnheader">Caixa de e-mail</span><span role="columnheader">Função</span><span role="columnheader">Estado</span><span role="columnheader" className="cell-right">Acções</span></div>
            {data.members.map((member) => {
              const assignedMailbox = data.mailboxes.find((box) => box.assigned_user_id === member.user_id)
              const availableMailboxes = data.mailboxes.filter((box) => box.status === "active" && (!box.assigned_user_id || box.assigned_user_id === member.user_id))
              return (
                <div className="table-group" key={member.id}>
                  <div className="table-row" role="row">
                    <span className="cell-person" data-label="Pessoa"><span className="user-avatar small-avatar">{member.full_name.slice(0, 1).toUpperCase()}</span><span className="cell-primary">{member.full_name}<small>{member.personal_email}</small></span></span>
                    <span data-label="Caixa de e-mail">{assignedMailbox?.email ?? "—"}</span>
                    <span data-label="Função"><span className="role-chip">{member.role}</span></span>
                    <span data-label="Estado"><span className={`state-pill ${member.status}`}>{member.status}</span></span>
                    <span className="row-actions cell-right" data-label="Acções">
                      <button type="button" className="link-action" disabled={busy} onClick={() => manageMember(member.id, "reset")}>Repor acesso</button>
                      {member.status === "active" ? (
                        <button type="button" className="link-action danger" disabled={busy || member.user_id === identity.userId} onClick={() => manageMember(member.id, "suspend")}>Suspender</button>
                      ) : (
                        <button type="button" className="link-action" disabled={busy} onClick={() => manageMember(member.id, "restore")}>Restaurar</button>
                      )}
                    </span>
                  </div>
                  <details className="table-details">
                    <summary>Editar perfil e caixa de e-mail</summary>
                    <form className="form-row" onSubmit={(event) => updateMember(event, member.id)}>
                      <label className="field">Nome completo<input name="fullName" defaultValue={member.full_name} minLength={2} maxLength={120} required /></label>
                      <label className="field">E-mail pessoal<input name="personalEmail" type="email" defaultValue={member.personal_email} required /></label>
                      <label className="field">Função<select name="role" defaultValue={member.role}><option value="user">Utilizador</option><option value="admin">Admin</option></select></label>
                      <label className="field">Caixa de e-mail atribuída<select name="mailboxId" defaultValue={assignedMailbox?.id ?? ""}><option value="">Sem caixa de e-mail</option>{availableMailboxes.map((box) => <option key={box.id} value={box.id}>{box.email}</option>)}</select></label>
                      <button type="submit" className="btn btn-secondary" disabled={busy}>{busy ? "A guardar…" : "Guardar membro"}</button>
                    </form>
                  </details>
                </div>
              )
            })}
            {!data.members.length && <p className="empty-row">Ainda não foram convidadas pessoas.</p>}
          </div>
        </section>
      )}

      {data && section === "Actividade" && (
        <section className="panel">
          <div className="panel-head"><div><h2>Actividade administrativa</h2><p>Apenas metadados operacionais são registados. O conteúdo das mensagens nunca é exposto aqui.</p></div></div>
          <div className="activity-list">
            {data.activity.map((item) => (
              <div className="activity-row" key={item.id}>
                <span className="activity-mark" aria-hidden="true" />
                <div><strong>{item.action.replaceAll(".", " ")}</strong><small>{item.resource_type}</small></div>
                <span className="activity-time"><LocalTime value={item.created_at} /></span>
              </div>
            ))}
            {!data.activity.length && <p className="empty-row">Ainda não existem eventos registados.</p>}
          </div>
        </section>
      )}

      {data && section === "Definições" && (
        <section className="panel settings-panel">
          <div className="panel-head"><div><h2>Perfil da organização</h2><p>O nome apresentado a todos os membros desta organização.</p></div></div>
          <form className="form-row form-row-inset" onSubmit={(event) => submit(event, "/api/admin/settings")}>
            <label className="field">Nome da organização<input name="name" defaultValue={identity.organizationName} minLength={2} maxLength={120} required /></label>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "A guardar…" : "Guardar alterações"}</button>
          </form>
          <div className="settings-status">
            <span className={`state-dot ${identity.resendWebhookConfigured ? "verified" : ""}`} aria-hidden="true" />
            Recepção de correio: {identity.resendWebhookConfigured ? "segredo do webhook configurado" : "configuração do webhook necessária"}
          </div>
          <p className="settings-privacy">Administradors see activity metadata only. Message bodies, attachments and drafts remain private to their mailbox owners.</p>
        </section>
      )}
    </AdminLayout>
  )
}

function Overview({ data, identity, onNavigate }: { data: AdminOverview; identity: AdminIdentity; onNavigate: (section: AdminSection) => void }) {
  const attention = getAdminAttention({
    domains: data.domains,
    mailboxes: data.mailboxes,
    members: data.members,
    inboundConfigured: identity.resendWebhookConfigured,
  })
  const activeMembers = data.members.filter((member) => member.status === "active").length
  const assignedMailboxes = data.mailboxes.filter((mailbox) => mailbox.assigned_user_id).length

  return (
    <>
      <section className="panel attention-panel">
        <div className="panel-head">
          <div><h2>Requer atenção</h2><p>Situações que precisam de uma decisão administrativa.</p></div>
          <span className="count-chip">{attention.length}</span>
        </div>
        {attention.length ? (
          <div className="attention-list">
            {attention.map((item) => (
              <div className="attention-row" key={item.id}>
                <CircleAlert aria-hidden="true" />
                <div><strong>{item.title}</strong><span>{item.detail}</span></div>
                <button type="button" className="link-action" onClick={() => onNavigate(item.section as AdminSection)}>Abrir {item.section.toLowerCase()}</button>
              </div>
            ))}
          </div>
        ) : (
          <div className="all-clear"><CheckCircle2 aria-hidden="true" /> Nenhuma acção necessária — a organização está a funcionar normalmente.</div>
        )}
      </section>

      <div className="stat-strip" role="group" aria-label="Métricas da organização">
        <div className="stat"><span>PESSOAS</span><strong>{data.members.length}</strong><small>{activeMembers} activas</small></div>
        <div className="stat"><span>CAIXAS</span><strong>{data.mailboxes.length}</strong><small>{assignedMailboxes} atribuídas</small></div>
        <div className="stat"><span>RECEBIDAS</span><strong>{data.incomingCount}</strong><small>total</small></div>
        <div className="stat"><span>ENVIADAS</span><strong>{data.outgoingCount}</strong><small>total</small></div>
      </div>

      <div className="overview-grid">
        <section className="panel">
          <div className="panel-head"><div><h2>Saúde dos domínios</h2><p>Estado de verificação dos domínios ligados.</p></div><button type="button" className="link-action" onClick={() => onNavigate("Domínios")}>Gerir</button></div>
          {data.domains.length ? data.domains.slice(0, 5).map((domain) => (
            <div className="compact-row" key={domain.id}>
              <span className={`state-dot ${domain.status}`} aria-hidden="true" />
              <strong>{domain.domain}</strong>
              <span className={`state-pill ${domain.status}`}>{domain.status}</span>
            </div>
          )) : <p className="empty-row">Ainda não existem domínios ligados. <button type="button" className="link-action" onClick={() => onNavigate("Domínios")}>Adicionar um domínio</button></p>}
        </section>
        <section className="panel">
          <div className="panel-head"><div><h2>Actividade recente</h2><p>Últimos eventos administrativos.</p></div><button type="button" className="link-action" onClick={() => onNavigate("Actividade")}>Ver tudo</button></div>
          {data.activity.length ? data.activity.slice(0, 5).map((item) => (
            <div className="activity-row" key={item.id}>
              <span className="activity-mark" aria-hidden="true" />
              <div><strong>{item.action.replaceAll(".", " ")}</strong><small>{item.resource_type}</small></div>
              <span className="activity-time"><LocalTime value={item.created_at} /></span>
            </div>
          )) : <p className="empty-row">As acções aparecerão aqui.</p>}
        </section>
      </div>
    </>
  )
}

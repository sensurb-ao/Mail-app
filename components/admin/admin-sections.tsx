"use client"

import { FormEvent, useState } from "react"
import { ArrowRight, AtSign, Check, CheckCircle2, CircleAlert, Clock, Globe, Inbox, RefreshCw, Search, Send, UserPlus, Users } from "lucide-react"
import { LocalTime } from "@/components/shared/local-time"
import { getAdminAttention } from "@/lib/admin-attention"
import {
  activityDetail, activityLabel, initials, matchesQuery, roleLabel, statusLabel,
  type AdminIdentity, type AdminOverview, type AdminSection, type DrawerState,
} from "./admin-types"

type Navigate = (section: AdminSection) => void
type OpenDrawer = (drawer: DrawerState) => void

function EmptyState({ icon: Icon, title, text, action }: { icon: typeof Inbox; title: string; text: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon aria-hidden="true" /></span>
      <strong>{title}</strong>
      <p>{text}</p>
      {action && <button type="button" className="btn btn-primary" onClick={action.onClick}>{action.label}</button>}
    </div>
  )
}

function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="search-box">
      <Search aria-hidden="true" />
      <span className="sr-only">{placeholder}</span>
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </label>
  )
}

function ActivityRows({ items }: { items: AdminOverview["activity"] }) {
  return items.map((item) => (
    <div className="activity-row" key={item.id}>
      <span className="activity-mark" aria-hidden="true" />
      <div><strong>{activityLabel(item.action)}</strong>{activityDetail(item) && <small>{activityDetail(item)}</small>}</div>
      <span className="activity-time"><LocalTime value={item.created_at} /></span>
    </div>
  ))
}

export function OverviewSection({ data, identity, onNavigate, onOpen }: { data: AdminOverview; identity: AdminIdentity; onNavigate: Navigate; onOpen: OpenDrawer }) {
  const attention = getAdminAttention({ domain: data.domain, mailboxes: data.mailboxes, members: data.members, invitations: data.invitations, inboundConfigured: identity.resendWebhookConfigured })
  const domainLabel = data.domain?.domain ?? data.domainName ?? "—"
  const users = data.members.filter((member) => member.role === "user")
  const steps = [
    { id: "domain", done: data.domain?.status === "verified", title: "Domínio de e-mail pronto", text: `Os endereços usam @${domainLabel}. O domínio é gerido pela plataforma — não precisa de configurar DNS.` },
    { id: "mailbox", done: data.mailboxes.length > 0, title: "Criar o primeiro endereço", text: "Pode criar já ao convidar uma pessoa, ou antes, para equipas como geral@ ou vendas@.", action: { label: "Criar endereço", onClick: () => onOpen({ kind: "mailbox" }) } },
    { id: "invite", done: data.invitations.length > 0 || users.length > 0, title: "Convidar a primeira pessoa", text: "A pessoa recebe um convite no e-mail pessoal e define a palavra-passe.", action: { label: "Convidar pessoa", onClick: () => onOpen({ kind: "invite" }) } },
    { id: "active", done: users.some((member) => member.status === "active"), title: "Primeira caixa activa", text: "Fica concluído automaticamente quando alguém aceita o convite." },
  ]
  const completed = steps.filter((step) => step.done).length
  const nextStep = steps.find((step) => !step.done)
  const pendingInvites = data.invitations.length

  return (
    <>
      {completed < steps.length && (
        <section className="panel setup-panel" aria-labelledby="setup-title">
          <div className="setup-head">
            <div>
              <p className="eyebrow">PRIMEIROS PASSOS</p>
              <h2 id="setup-title">Ponha a organização a funcionar</h2>
            </div>
            <div className="setup-progress" aria-label={`${completed} de ${steps.length} passos concluídos`}>
              <span>{completed}/{steps.length}</span>
              <div className="progress-track"><div style={{ width: `${(completed / steps.length) * 100}%` }} /></div>
            </div>
          </div>
          <ol className="setup-steps">
            {steps.map((step, index) => (
              <li key={step.id} className={`setup-step ${step.done ? "done" : ""} ${step === nextStep ? "current" : ""}`}>
                <span className="step-marker" aria-hidden="true">{step.done ? <Check /> : index + 1}</span>
                <div>
                  <strong>{step.title}</strong>
                  <p>{step.text}</p>
                </div>
                {!step.done && step.action && (
                  <button type="button" className={step === nextStep ? "btn btn-primary" : "btn btn-secondary"} onClick={step.action.onClick}>{step.action.label}</button>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {attention.length > 0 && (
        <section className="panel attention-panel">
          <div className="panel-head"><div><h2>Requer atenção</h2><p>Situações que precisam de uma decisão.</p></div><span className="count-chip">{attention.length}</span></div>
          <div className="attention-list">
            {attention.map((item) => (
              <div className="attention-row" key={item.id}>
                <CircleAlert aria-hidden="true" />
                <div><strong>{item.title}</strong><span>{item.detail}</span></div>
                <button type="button" className="link-action" onClick={() => onNavigate(item.section as AdminSection)}>Ver <ArrowRight aria-hidden="true" /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="stat-strip" role="group" aria-label="Métricas da organização">
        <button type="button" className="stat" onClick={() => onNavigate("Pessoas")}><span><Users aria-hidden="true" />Pessoas</span><strong>{data.members.length}</strong><small>{pendingInvites ? `${pendingInvites} convite${pendingInvites === 1 ? "" : "s"} pendente${pendingInvites === 1 ? "" : "s"}` : `${data.members.filter((member) => member.status === "active").length} activas`}</small></button>
        <button type="button" className="stat" onClick={() => onNavigate("Endereços")}><span><AtSign aria-hidden="true" />Endereços</span><strong>{data.mailboxes.length}</strong><small>{data.mailboxes.filter((box) => box.assigned_user_id).length} atribuídos</small></button>
        <div className="stat"><span><Inbox aria-hidden="true" />Recebidas</span><strong>{data.incomingCount}</strong><small>mensagens</small></div>
        <div className="stat"><span><Send aria-hidden="true" />Enviadas</span><strong>{data.outgoingCount}</strong><small>mensagens</small></div>
      </div>

      <div className="overview-grid">
        <section className="panel">
          <div className="panel-head"><div><h2>Pessoas</h2><p>Membros e convites mais recentes.</p></div><button type="button" className="link-action" onClick={() => onNavigate("Pessoas")}>Ver todas <ArrowRight aria-hidden="true" /></button></div>
          {data.invitations.slice(0, 3).map((invitation) => (
            <div className="compact-row" key={invitation.id}>
              <span className="user-avatar small-avatar muted-avatar">{initials(invitation.full_name)}</span>
              <span className="compact-text"><strong>{invitation.full_name}</strong><small>{invitation.personal_email}</small></span>
              <span className="state-pill invited">{statusLabel("invited")}</span>
            </div>
          ))}
          {data.members.slice(0, Math.max(0, 5 - Math.min(3, data.invitations.length))).map((member) => (
            <div className="compact-row" key={member.id}>
              <span className="user-avatar small-avatar">{initials(member.full_name)}</span>
              <span className="compact-text"><strong>{member.full_name}</strong><small>{roleLabel(member.role)}</small></span>
              <span className={`state-pill ${member.status}`}>{statusLabel(member.status)}</span>
            </div>
          ))}
        </section>
        <section className="panel">
          <div className="panel-head"><div><h2>Actividade recente</h2><p>Últimos eventos administrativos.</p></div><button type="button" className="link-action" onClick={() => onNavigate("Actividade")}>Ver tudo <ArrowRight aria-hidden="true" /></button></div>
          {data.activity.length ? <ActivityRows items={data.activity.slice(0, 5)} /> : <p className="empty-row">As acções aparecerão aqui.</p>}
        </section>
      </div>
    </>
  )
}

export function PeopleSection({ data, identity, busy, onOpen, onRevoke }: { data: AdminOverview; identity: AdminIdentity; busy: boolean; onOpen: OpenDrawer; onRevoke: (id: string, name: string) => void }) {
  const [query, setQuery] = useState("")
  const mailboxById = new Map(data.mailboxes.map((box) => [box.id, box]))
  const invitations = data.invitations.filter((invitation) => matchesQuery(query, invitation.full_name, invitation.personal_email))
  const members = data.members.filter((member) => matchesQuery(query, member.full_name, member.personal_email, data.mailboxes.find((box) => box.assigned_user_id === member.user_id)?.email))
  const isEmpty = !data.members.length && !data.invitations.length

  return (
    <section className="panel">
      <div className="section-toolbar">
        <SearchField value={query} onChange={setQuery} placeholder="Procurar por nome ou e-mail" />
        <button type="button" className="btn btn-primary" onClick={() => onOpen({ kind: "invite" })}><UserPlus aria-hidden="true" />Convidar pessoa</button>
      </div>
      {isEmpty ? (
        <EmptyState icon={Users} title="Ainda não há pessoas" text="Convide a primeira pessoa e crie o endereço dela no mesmo passo." action={{ label: "Convidar pessoa", onClick: () => onOpen({ kind: "invite" }) }} />
      ) : (
        <div className="data-table people-table" role="table">
          <div className="table-head" role="row"><span role="columnheader">Pessoa</span><span role="columnheader">Endereço</span><span role="columnheader">Função</span><span role="columnheader">Estado</span><span role="columnheader" className="cell-right"><span className="sr-only">Acções</span></span></div>
          {invitations.map((invitation) => (
            <div className="table-row" role="row" key={invitation.id}>
              <span className="cell-person" data-label="Pessoa"><span className="user-avatar small-avatar muted-avatar">{initials(invitation.full_name)}</span><span className="cell-primary">{invitation.full_name}<small>{invitation.personal_email}</small></span></span>
              <span data-label="Endereço">{invitation.mailbox_id ? mailboxById.get(invitation.mailbox_id)?.email ?? "—" : "—"}</span>
              <span data-label="Função"><span className="role-chip">{roleLabel(invitation.role)}</span></span>
              <span data-label="Estado"><span className="state-pill invited"><Clock aria-hidden="true" />{statusLabel("invited")}</span><small>expira <LocalTime value={invitation.expires_at} format="date" /></small></span>
              <span className="row-actions cell-right"><button type="button" className="link-action danger" disabled={busy} onClick={() => onRevoke(invitation.id, invitation.full_name)}>Cancelar convite</button></span>
            </div>
          ))}
          {members.map((member) => {
            const mailbox = data.mailboxes.find((box) => box.assigned_user_id === member.user_id)
            return (
              <div
                className="table-row clickable"
                role="row"
                key={member.id}
                tabIndex={0}
                onClick={() => onOpen({ kind: "member", memberId: member.id })}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault()
                    onOpen({ kind: "member", memberId: member.id })
                  }
                }}
              >
                <span className="cell-person" data-label="Pessoa"><span className="user-avatar small-avatar">{initials(member.full_name)}</span><span className="cell-primary">{member.full_name}{member.user_id === identity.userId && <em className="you-tag">você</em>}<small>{member.personal_email}</small></span></span>
                <span data-label="Endereço">{mailbox?.email ?? "—"}</span>
                <span data-label="Função"><span className="role-chip">{roleLabel(member.role)}</span></span>
                <span data-label="Estado"><span className={`state-pill ${member.status}`}>{statusLabel(member.status)}</span></span>
                <span className="row-actions cell-right"><button type="button" className="btn-small" onClick={(event) => { event.stopPropagation(); onOpen({ kind: "member", memberId: member.id }) }}>Gerir</button></span>
              </div>
            )
          })}
          {!invitations.length && !members.length && <p className="empty-row">Nenhum resultado para “{query}”.</p>}
        </div>
      )}
    </section>
  )
}

export function MailboxesSection({ data, onOpen }: { data: AdminOverview; onOpen: OpenDrawer }) {
  const [query, setQuery] = useState("")
  const memberByUser = new Map(data.members.map((member) => [member.user_id, member]))
  const inviteByMailbox = new Map(data.invitations.filter((invitation) => invitation.mailbox_id).map((invitation) => [invitation.mailbox_id as string, invitation]))
  const mailboxes = data.mailboxes.filter((box) => matchesQuery(query, box.email, box.display_name, box.assigned_user_id ? memberByUser.get(box.assigned_user_id)?.full_name : null))

  return (
    <section className="panel">
      <div className="section-toolbar">
        <SearchField value={query} onChange={setQuery} placeholder="Procurar endereço" />
        <button type="button" className="btn btn-primary" onClick={() => onOpen({ kind: "mailbox" })}><AtSign aria-hidden="true" />Novo endereço</button>
      </div>
      {!data.mailboxes.length ? (
        <EmptyState icon={AtSign} title="Ainda não há endereços" text={`Crie endereços @${data.domain?.domain ?? data.domainName ?? ""} para pessoas ou equipas.`} action={{ label: "Criar endereço", onClick: () => onOpen({ kind: "mailbox" }) }} />
      ) : (
        <div className="data-table mailbox-table" role="table">
          <div className="table-head" role="row"><span role="columnheader">Endereço</span><span role="columnheader">Atribuído a</span><span role="columnheader">Estado</span><span role="columnheader" className="cell-right"><span className="sr-only">Acções</span></span></div>
          {mailboxes.map((box) => {
            const owner = box.assigned_user_id ? memberByUser.get(box.assigned_user_id) : null
            const invite = inviteByMailbox.get(box.id)
            return (
              <div className="table-row" role="row" key={box.id}>
                <span className="cell-primary" data-label="Endereço">{box.email}<small>{box.display_name}</small></span>
                <span data-label="Atribuído a">{owner ? owner.full_name : invite ? <span className="cell-muted">Reservado para {invite.full_name}</span> : <span className="cell-muted">Disponível</span>}</span>
                <span data-label="Estado"><span className={`state-pill ${box.status}`}>{statusLabel(box.status)}</span></span>
                <span className="row-actions cell-right">
                  {!owner && !invite && box.status === "active" && <button type="button" className="btn-small" onClick={() => onOpen({ kind: "invite", mailboxId: box.id })}>Atribuir</button>}
                </span>
              </div>
            )
          })}
          {!mailboxes.length && <p className="empty-row">Nenhum resultado para “{query}”.</p>}
        </div>
      )}
    </section>
  )
}

export function ActivitySection({ data }: { data: AdminOverview }) {
  return (
    <section className="panel">
      <div className="panel-head"><div><h2>Actividade administrativa</h2><p>Apenas metadados operacionais. O conteúdo das mensagens nunca é exposto aqui.</p></div></div>
      {data.activity.length ? <div className="activity-list"><ActivityRows items={data.activity} /></div> : <p className="empty-row">Ainda não existem eventos registados.</p>}
    </section>
  )
}

export function SettingsSection({ data, identity, busy, onSaveName, onRefreshDomain }: {
  data: AdminOverview
  identity: AdminIdentity
  busy: boolean
  onSaveName: (event: FormEvent<HTMLFormElement>) => void
  onRefreshDomain: () => void
}) {
  const domain = data.domain
  const checks = domain ? [
    { label: "Envio", state: domain.status },
    { label: "Recepção (MX)", state: domain.mx_status },
    { label: "SPF", state: domain.spf_status },
    { label: "DKIM", state: domain.dkim_status },
  ] : []

  return (
    <div className="settings-stack">
      <section className="panel">
        <div className="panel-head"><div><h2>Perfil da organização</h2><p>O nome apresentado a todos os membros.</p></div></div>
        <form className="form-row" onSubmit={onSaveName}>
          <label className="field">Nome da organização<input name="name" defaultValue={identity.organizationName} minLength={2} maxLength={120} required /></label>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "A guardar…" : "Guardar"}</button>
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div><h2>Domínio de e-mail</h2><p>Gerido pela plataforma através do Resend. Não é preciso configurar DNS.</p></div>
          <button type="button" className="btn-small" disabled={busy} onClick={onRefreshDomain}><RefreshCw aria-hidden="true" />Verificar novamente</button>
        </div>
        <div className="domain-card">
          <span className="domain-icon"><Globe aria-hidden="true" /></span>
          <div>
            <strong>@{domain?.domain ?? data.domainName ?? "não configurado"}</strong>
            <small>{domain ? (domain.status === "verified" ? "Pronto para enviar" : "A aguardar verificação no Resend") : data.domainError}</small>
          </div>
        </div>
        {checks.length > 0 && (
          <ul className="check-list">
            {checks.map((check) => (
              <li key={check.label}><span className={`state-dot ${check.state}`} aria-hidden="true" />{check.label}<span className={`state-pill ${check.state}`}>{statusLabel(check.state)}</span></li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="panel-head"><div><h2>Recepção de correio</h2><p>Ligação entre o Resend e esta aplicação.</p></div></div>
        <div className="settings-status">
          {identity.resendWebhookConfigured ? <CheckCircle2 aria-hidden="true" className="ok" /> : <CircleAlert aria-hidden="true" className="warn" />}
          {identity.resendWebhookConfigured ? "Webhook de recepção configurado." : "Webhook de recepção por configurar (RESEND_WEBHOOK_SECRET)."}
        </div>
        <p className="settings-privacy">Os administradores vêem apenas metadados. O conteúdo das mensagens, anexos e rascunhos é privado de cada caixa.</p>
      </section>
    </div>
  )
}

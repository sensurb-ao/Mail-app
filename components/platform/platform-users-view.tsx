"use client"

import { FormEvent, useState } from "react"
import { Building2, Clock, Mail, Search, ShieldCheck, Trash2, UserCheck, Users } from "lucide-react"
import { LocalTime } from "@/components/shared/local-time"
import { Drawer } from "@/components/shared/drawer"
import {
  filterPlatformUsers,
  platformUserInitials,
  platformUserStatusLabel,
  type PlatformPendingInvitation,
  type PlatformUser,
  type PlatformUserRoleFilter,
} from "@/lib/platform-users"
import type { PlatformOrganization } from "@/app/api/platform/organizations/route"

function roleLabel(role: "admin" | "user") {
  return role === "admin" ? "Administrador" : "Utilizador"
}

export function PlatformUsersSection({
  users,
  invitations,
  organizations,
  isLoading,
  error,
  organizationFilter,
  deletingUserId,
  onOrganizationFilterChange,
  onSelectUser,
  onDeleteUser,
  onRetry,
}: {
  users: PlatformUser[]
  invitations: PlatformPendingInvitation[]
  organizations: PlatformOrganization[]
  isLoading: boolean
  error?: Error
  organizationFilter: string
  deletingUserId: string | null
  onOrganizationFilterChange: (organizationId: string) => void
  onSelectUser: (user: PlatformUser) => void
  onDeleteUser: (user: PlatformUser) => void
  onRetry: () => void
}) {
  const [query, setQuery] = useState("")
  const [roleFilter, setRoleFilter] = useState<PlatformUserRoleFilter>("all")

  const filteredUsers = filterPlatformUsers(users, {
    query,
    role: roleFilter,
    organizationId: organizationFilter,
  })

  const filteredInvitations = invitations.filter((item) => {
    if (organizationFilter !== "all" && item.organizationId !== organizationFilter) return false
    const needle = query.trim().toLowerCase()
    if (!needle) return true
    return [item.fullName, item.personalEmail, item.organizationName, item.mailboxEmail]
      .some((value) => typeof value === "string" && value.toLowerCase().includes(needle))
  })

  const hasFilters = Boolean(query.trim()) || roleFilter !== "all" || organizationFilter !== "all"

  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Utilizadores da plataforma</h2>
            <p>Detalhes base das contas registadas, incluindo super administradores e membros de organizações. Sem acesso ao conteúdo de mensagens.</p>
          </div>
          <span className="count-chip">{filteredUsers.length}</span>
        </div>

        <div className="platform-filters">
          <label className="search-box">
            <Search aria-hidden="true" />
            <span className="sr-only">Procurar utilizadores</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Procurar por nome, e-mail, organização ou endereço"
            />
          </label>
          <select
            aria-label="Filtrar por perfil"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value as PlatformUserRoleFilter)}
          >
            <option value="all">Todos os perfis</option>
            <option value="super_admin">Super admins</option>
            <option value="admin">Administradores de organização</option>
            <option value="user">Utilizadores de correio</option>
            <option value="unassigned">Sem organização</option>
          </select>
          {organizations.length > 0 && (
            <select
              aria-label="Filtrar por organização"
              value={organizationFilter}
              onChange={(event) => onOrganizationFilterChange(event.target.value)}
            >
              <option value="all">Todas as organizações</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>{org.name}</option>
              ))}
            </select>
          )}
          {hasFilters && (
            <button
              type="button"
              className="link-action"
              onClick={() => {
                setQuery("")
                setRoleFilter("all")
                onOrganizationFilterChange("all")
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>

        {error && (
          <p className="inline-error" role="alert">
            {error.message}{" "}
            <button type="button" className="link-action" onClick={onRetry}>Tentar novamente</button>
          </p>
        )}
        {isLoading && <div className="skeleton-stack"><div /></div>}

        {!isLoading && !error && users.length === 0 && (
          <div className="empty-state">
            <span className="empty-icon"><Users aria-hidden="true" /></span>
            <strong>Nenhum utilizador encontrado</strong>
            <p>Os utilizadores registados na plataforma aparecerão listados aqui.</p>
          </div>
        )}

        {!isLoading && users.length > 0 && (
          <div className="data-table platform-users-table" role="table">
            <div className="table-head" role="row">
              <span role="columnheader">Utilizador</span>
              <span role="columnheader">Perfil e organização</span>
              <span role="columnheader">Endereço de correio</span>
              <span role="columnheader">Estado</span>
              <span role="columnheader" className="cell-right">Último acesso</span>
            </div>

            {filteredUsers.map((user) => {
              const mailboxes = user.memberships
                .map((item) => item.mailboxEmail)
                .filter((value): value is string => Boolean(value))

              return (
                <div
                  className="table-row clickable"
                  role="row"
                  key={user.id}
                  tabIndex={0}
                  onClick={() => onSelectUser(user)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault()
                      onSelectUser(user)
                    }
                  }}
                >
                  <span className="cell-person" data-label="Utilizador">
                    <span className="user-avatar small-avatar">{platformUserInitials(user.displayName)}</span>
                    <span className="cell-primary">
                      {user.fullName ?? user.displayName}
                      {user.isCurrentUser && <em className="you-tag">você</em>}
                      <small>{user.email}</small>
                    </span>
                  </span>

                  <span data-label="Perfil e organização" className="cell-badges">
                    {user.isPlatformAdmin && <span className="role-chip super-admin">Super admin</span>}
                    {user.memberships.map((item) => (
                      <span key={item.memberId} className="role-chip" title={`${item.organizationName} · ${roleLabel(item.role)}`}>
                        {item.organizationName} · {roleLabel(item.role)}
                      </span>
                    ))}
                    {!user.isPlatformAdmin && user.memberships.length === 0 && (
                      <span className="cell-muted">Sem organização</span>
                    )}
                  </span>

                  <span data-label="Endereço de correio">
                    {mailboxes.length > 0 ? (
                      <span className="cell-primary">
                        {mailboxes[0]}
                        {mailboxes.length > 1 && <small>+{mailboxes.length - 1} endereço{mailboxes.length - 1 === 1 ? "" : "s"}</small>}
                      </span>
                    ) : (
                      <span className="cell-muted">-</span>
                    )}
                  </span>

                  <span data-label="Estado">
                    <span className={`state-pill ${user.status}`}>{platformUserStatusLabel(user.status)}</span>
                  </span>

                  <span data-label="Último acesso" className="row-actions cell-right">
                    <span className="cell-muted">
                      {user.lastSignInAt ? <LocalTime value={user.lastSignInAt} format="date" /> : "Nunca entrou"}
                    </span>
                    <button
                      type="button"
                      className="btn-small"
                      onClick={(event) => {
                        event.stopPropagation()
                        onSelectUser(user)
                      }}
                    >
                      Detalhes
                    </button>
                    {!user.isCurrentUser && (
                      <button
                        type="button"
                        className="btn-small danger"
                        disabled={deletingUserId !== null}
                        aria-label={`Remover conta de ${user.fullName ?? user.email}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          onDeleteUser(user)
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                        {deletingUserId === user.id ? "A remover…" : "Remover conta"}
                      </button>
                    )}
                  </span>
                </div>
              )
            })}

            {filteredUsers.length === 0 && (
              <p className="empty-row">Nenhum utilizador corresponde aos filtros aplicados.</p>
            )}
          </div>
        )}
      </section>

      {filteredInvitations.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Convites pendentes</h2>
              <p>Pessoas convidadas que ainda não concluíram a activação da conta.</p>
            </div>
            <span className="count-chip">{filteredInvitations.length}</span>
          </div>

          <div className="data-table platform-invites-table" role="table">
            <div className="table-head" role="row">
              <span role="columnheader">Pessoa</span>
              <span role="columnheader">Organização</span>
              <span role="columnheader">Endereço reservado</span>
              <span role="columnheader">Função</span>
              <span role="columnheader">Expira em</span>
            </div>
            {filteredInvitations.map((invitation) => (
              <div className="table-row" role="row" key={invitation.id}>
                <span className="cell-person" data-label="Pessoa">
                  <span className="user-avatar small-avatar muted-avatar">{platformUserInitials(invitation.fullName)}</span>
                  <span className="cell-primary">
                    {invitation.fullName}
                    <small>{invitation.personalEmail}</small>
                  </span>
                </span>
                <span data-label="Organização">{invitation.organizationName}</span>
                <span data-label="Endereço reservado">{invitation.mailboxEmail ?? <span className="cell-muted">-</span>}</span>
                <span data-label="Função"><span className="role-chip">{roleLabel(invitation.role)}</span></span>
                <span data-label="Expira em">
                  <span className="state-pill invited"><Clock aria-hidden="true" /><LocalTime value={invitation.expiresAt} format="date" /></span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

export function PlatformUserDetailsDrawer({
  user,
  deleting,
  onClose,
  onOpenOwnAccount,
  onDeleteUser,
}: {
  user: PlatformUser | null
  deleting: boolean
  onClose: () => void
  onOpenOwnAccount: () => void
  onDeleteUser: (user: PlatformUser) => void
}) {
  return (
    <Drawer
      open={Boolean(user)}
      title={user ? (user.fullName ?? user.displayName) : "Utilizador"}
      description={user?.email}
      onClose={onClose}
    >
      {user && (
        <div className="drawer-form">
          <div className="drawer-body">
            <div className="detail-card">
              <span className="user-avatar detail-avatar">{platformUserInitials(user.displayName)}</span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong className="detail-card-title">
                  {user.fullName ?? user.displayName}
                  {user.isCurrentUser && <em className="you-tag">você</em>}
                </strong>
                <small className="detail-card-sub">{user.email}</small>
                <div className="cell-badges" style={{ marginTop: 8 }}>
                  <span className={`state-pill ${user.status}`}>{platformUserStatusLabel(user.status)}</span>
                  {user.isPlatformAdmin && <span className="role-chip super-admin">Super admin</span>}
                </div>
              </div>
            </div>

            <section className="drawer-section" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
              <h3>Dados base da conta</h3>
              <dl className="detail-list">
                <div className="detail-row">
                  <dt>Nome completo</dt>
                  <dd>{user.fullName ?? <span className="cell-muted">Não definido</span>}</dd>
                </div>
                <div className="detail-row">
                  <dt>E-mail de acesso</dt>
                  <dd>{user.email}</dd>
                </div>
                <div className="detail-row">
                  <dt>ID de utilizador</dt>
                  <dd><code>{user.id}</code></dd>
                </div>
                <div className="detail-row">
                  <dt>Confirmação de e-mail</dt>
                  <dd>{user.emailConfirmed ? "Confirmado" : "Por confirmar"}</dd>
                </div>
                <div className="detail-row">
                  <dt>Criada em</dt>
                  <dd><LocalTime value={user.createdAt} format="date-time" /></dd>
                </div>
                <div className="detail-row">
                  <dt>Último início de sessão</dt>
                  <dd>{user.lastSignInAt ? <LocalTime value={user.lastSignInAt} format="date-time" /> : <span className="cell-muted">Nunca entrou</span>}</dd>
                </div>
                {user.isPlatformAdmin && user.platformAdminSince && (
                  <div className="detail-row">
                    <dt>Super admin desde</dt>
                    <dd><LocalTime value={user.platformAdminSince} format="date-time" /></dd>
                  </div>
                )}
              </dl>
            </section>

            <section className="drawer-section">
              <h3>Organizações e endereços</h3>
              {user.memberships.length === 0 ? (
                <p className="drawer-note">
                  {user.isPlatformAdmin
                    ? "Esta conta tem acesso a nível da plataforma e não está vinculada a nenhuma organização."
                    : "Esta conta ainda não está associada a nenhuma organização."}
                </p>
              ) : (
                <div className="detail-memberships">
                  {user.memberships.map((membership) => (
                    <div key={membership.memberId} className="detail-membership-card">
                      <div className="detail-membership-head">
                        <strong><Building2 aria-hidden="true" /> {membership.organizationName}</strong>
                        <span className={`state-pill ${membership.status}`}>{membership.status === "active" ? "Activo" : "Suspenso"}</span>
                      </div>
                      <dl className="detail-list compact">
                        <div className="detail-row">
                          <dt>Função</dt>
                          <dd>{roleLabel(membership.role)}</dd>
                        </div>
                        <div className="detail-row">
                          <dt>E-mail pessoal</dt>
                          <dd>{membership.personalEmail}</dd>
                        </div>
                        <div className="detail-row">
                          <dt>Endereço atribuído</dt>
                          <dd>{membership.mailboxEmail ?? <span className="cell-muted">Sem endereço</span>}</dd>
                        </div>
                        <div className="detail-row">
                          <dt>Membro desde</dt>
                          <dd><LocalTime value={membership.createdAt} format="date" /></dd>
                        </div>
                      </dl>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="drawer-section">
              <h3>Acções da conta</h3>
              <button
                type="button"
                className="action-row danger"
                disabled={deleting || user.isCurrentUser}
                onClick={() => onDeleteUser(user)}
              >
                <Trash2 aria-hidden="true" />
                <span>
                  <strong>{deleting ? "A remover conta…" : "Remover conta"}</strong>
                  <small>
                    {user.isCurrentUser
                      ? "Não pode remover a sua própria conta com sessão iniciada."
                      : "Apaga permanentemente esta conta da plataforma, liberta endereços atribuídos e remove associações."}
                  </small>
                </span>
              </button>
            </section>

            <p className="drawer-note">Apenas metadados base da conta. O conteúdo das mensagens, anexos e rascunhos permanece privado.</p>
          </div>

          <footer className="drawer-foot">
            {user.isCurrentUser && (
              <button type="button" className="btn btn-primary" onClick={onOpenOwnAccount}>
                Gerir os meus dados
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={onClose}>Fechar</button>
          </footer>
        </div>
      )}
    </Drawer>
  )
}

export function PlatformAccountSection({
  account,
  busy,
  onSaveFullName,
}: {
  account: PlatformUser
  busy: boolean
  onSaveFullName: (fullName: string) => Promise<void>
}) {
  const [fullName, setFullName] = useState(account.fullName ?? "")
  const [error, setError] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleaned = fullName.trim().replace(/\s+/g, " ")
    if (cleaned.length < 2 || cleaned.length > 120) {
      setError("Indique um nome completo entre 2 e 120 caracteres.")
      return
    }
    setError("")
    try {
      await onSaveFullName(cleaned)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível actualizar o nome.")
    }
  }

  return (
    <div className="settings-stack">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Os meus dados</h2>
            <p>Informações base da sua conta de super administrador da plataforma.</p>
          </div>
          <span className="role-chip super-admin"><ShieldCheck aria-hidden="true" style={{ width: 12, height: 12, marginRight: 4 }} />Super admin</span>
        </div>

        <div className="detail-card" style={{ marginBottom: 18 }}>
          <span className="user-avatar detail-avatar">{platformUserInitials(account.displayName)}</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <strong className="detail-card-title">{account.fullName ?? account.displayName}</strong>
            <small className="detail-card-sub">{account.email}</small>
            <div className="cell-badges" style={{ marginTop: 8 }}>
              <span className={`state-pill ${account.status}`}>{platformUserStatusLabel(account.status)}</span>
              <span className="role-chip"><UserCheck aria-hidden="true" style={{ width: 12, height: 12, marginRight: 4 }} />{account.emailConfirmed ? "E-mail confirmado" : "Por confirmar"}</span>
            </div>
          </div>
        </div>

        <dl className="detail-list">
          <div className="detail-row">
            <dt>E-mail de acesso</dt>
            <dd>{account.email}</dd>
          </div>
          <div className="detail-row">
            <dt>ID de utilizador</dt>
            <dd><code>{account.id}</code></dd>
          </div>
          <div className="detail-row">
            <dt>Perfil</dt>
            <dd>Super administrador da plataforma</dd>
          </div>
          <div className="detail-row">
            <dt>Conta criada em</dt>
            <dd><LocalTime value={account.createdAt} format="date-time" /></dd>
          </div>
          {account.platformAdminSince && (
            <div className="detail-row">
              <dt>Super admin desde</dt>
              <dd><LocalTime value={account.platformAdminSince} format="date-time" /></dd>
            </div>
          )}
          <div className="detail-row">
            <dt>Último início de sessão</dt>
            <dd>{account.lastSignInAt ? <LocalTime value={account.lastSignInAt} format="date-time" /> : <span className="cell-muted">Sessão actual</span>}</dd>
          </div>
        </dl>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Nome de apresentação</h2>
            <p>Actualize o nome associado à sua conta de super administrador.</p>
          </div>
        </div>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <form className="form-row" onSubmit={submit}>
          <label className="field">
            Nome completo
            <input
              name="fullName"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Ex.: Ludovina Quinguaia"
              minLength={2}
              maxLength={120}
              required
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "A guardar…" : "Guardar"}
          </button>
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Organizações associadas</h2>
            <p>Participação desta conta em organizações da plataforma.</p>
          </div>
        </div>
        {account.memberships.length === 0 ? (
          <p className="settings-privacy" style={{ marginTop: 0 }}>
            A sua conta opera exclusivamente ao nível de super administração da plataforma e não está vinculada a uma caixa de correio de organização.
          </p>
        ) : (
          <div className="detail-memberships">
            {account.memberships.map((membership) => (
              <div key={membership.memberId} className="detail-membership-card">
                <div className="detail-membership-head">
                  <strong><Building2 aria-hidden="true" /> {membership.organizationName}</strong>
                  <span className="role-chip">{roleLabel(membership.role)}</span>
                </div>
                {membership.mailboxEmail && (
                  <p className="drawer-note" style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
                    <Mail aria-hidden="true" style={{ width: 13, height: 13 }} /> {membership.mailboxEmail}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

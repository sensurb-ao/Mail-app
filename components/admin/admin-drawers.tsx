"use client"

import { FormEvent, useMemo, useState } from "react"
import { KeyRound, ShieldOff, ShieldCheck, Trash2 } from "lucide-react"
import { roleLabel, suggestLocalPart, type AdminMember, type AdminOverview } from "./admin-types"

type Submit = (payload: Record<string, string>) => Promise<boolean>

function useAvailableMailboxes(data: AdminOverview, memberUserId?: string) {
  return useMemo(() => {
    const reserved = new Set(data.invitations.map((invitation) => invitation.mailbox_id).filter(Boolean))
    return data.mailboxes.filter((box) => box.status === "active" && ((!box.assigned_user_id && !reserved.has(box.id)) || (memberUserId && box.assigned_user_id === memberUserId)))
  }, [data, memberUserId])
}

function DrawerFooter({ busy, submitLabel, busyLabel, disabled, onCancel }: { busy: boolean; submitLabel: string; busyLabel: string; disabled?: boolean; onCancel: () => void }) {
  return (
    <footer className="drawer-foot">
      <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancelar</button>
      <button type="submit" className="btn btn-primary" disabled={busy || disabled}>{busy ? busyLabel : submitLabel}</button>
    </footer>
  )
}

function AddressInput({ value, domain, onChange, autoFocus }: { value: string; domain: string; onChange: (value: string) => void; autoFocus?: boolean }) {
  return (
    <div className="address-input">
      <input
        name="localPart"
        value={value}
        onChange={(event) => onChange(event.target.value.toLowerCase().replace(/\s+/g, ""))}
        placeholder="nome.apelido"
        pattern="[a-z0-9]([a-z0-9._+\-]{0,62}[a-z0-9])?"
        title="Letras minúsculas, números, pontos e hífenes."
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        required
      />
      <span>@{domain}</span>
    </div>
  )
}

export function InviteForm({ data, presetMailboxId, busy, onSubmit, onCancel }: {
  data: AdminOverview
  presetMailboxId?: string
  busy: boolean
  onSubmit: Submit
  onCancel: () => void
}) {
  const available = useAvailableMailboxes(data)
  const domain = data.domain?.domain ?? data.domainName ?? "dominio"
  const domainReady = data.domain?.status === "verified"
  const [fullName, setFullName] = useState("")
  const [personalEmail, setPersonalEmail] = useState("")
  const [role, setRole] = useState<"user" | "admin">("user")
  const [mode, setMode] = useState<"new" | "existing" | "none">(presetMailboxId ? "existing" : "new")
  const [localPart, setLocalPart] = useState("")
  const [localPartEdited, setLocalPartEdited] = useState(false)
  const [mailboxId, setMailboxId] = useState(presetMailboxId ?? "")

  const address = localPartEdited ? localPart : suggestLocalPart(fullName)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const payload: Record<string, string> = { fullName, personalEmail, role }
    if (mode === "new") payload.newLocalPart = address
    else if (mode === "existing") payload.mailboxId = mailboxId
    await onSubmit(payload)
  }

  return (
    <form className="drawer-form" onSubmit={submit}>
      <div className="drawer-body">
        <label className="field">Nome completo
          <input value={fullName} onChange={(event) => setFullName(event.target.value)} minLength={2} maxLength={120} autoComplete="off" autoFocus required />
        </label>
        <label className="field">E-mail pessoal
          <input type="email" value={personalEmail} onChange={(event) => setPersonalEmail(event.target.value)} placeholder="nome@gmail.com" autoComplete="off" required />
          <span className="field-help">O convite é enviado para este e-mail. A pessoa define a palavra-passe ao aceitar.</span>
        </label>

        <fieldset className="field">
          <legend>Função</legend>
          <div className="segmented" role="radiogroup">
            <button type="button" role="radio" aria-checked={role === "user"} className={role === "user" ? "active" : ""} onClick={() => { setRole("user"); if (mode === "none") setMode("new") }}>Utilizador<small>Usa uma caixa de e-mail</small></button>
            <button type="button" role="radio" aria-checked={role === "admin"} className={role === "admin" ? "active" : ""} onClick={() => setRole("admin")}>Administrador<small>Gere a organização</small></button>
          </div>
        </fieldset>

        {(
          <fieldset className="field">
            <legend>Endereço de e-mail {role === "admin" ? <span className="muted-inline">(opcional)</span> : null}</legend>
            <div className={role === "admin" ? "segmented compact three" : "segmented compact"} role="radiogroup">
              <button type="button" role="radio" aria-checked={mode === "new"} className={mode === "new" ? "active" : ""} onClick={() => setMode("new")}>Criar novo</button>
              <button type="button" role="radio" aria-checked={mode === "existing"} className={mode === "existing" ? "active" : ""} disabled={!available.length} onClick={() => setMode("existing")}>Usar existente ({available.length})</button>
              {role === "admin" && <button type="button" role="radio" aria-checked={mode === "none"} className={mode === "none" ? "active" : ""} onClick={() => setMode("none")}>Sem e-mail</button>}
            </div>
            {mode === "none" ? (
              <span className="field-help">Este administrador vai gerir a organização sem caixa de e-mail própria.</span>
            ) : mode === "new" ? (
              <>
                <AddressInput value={address} domain={domain} onChange={(value) => { setLocalPart(value); setLocalPartEdited(true) }} />
                <span className="field-help">{domainReady ? "Sugerido a partir do nome. Pode alterar." : data.domainError ?? "O domínio da plataforma ainda não está pronto."}</span>
              </>
            ) : (
              <select value={mailboxId} onChange={(event) => setMailboxId(event.target.value)} required>
                <option value="" disabled>Seleccionar endereço</option>
                {available.map((box) => <option key={box.id} value={box.id}>{box.email}</option>)}
              </select>
            )}
          </fieldset>
        )}
        <p className="drawer-note">O convite é de uso único e expira em 72 horas.</p>
      </div>
      <DrawerFooter busy={busy} submitLabel="Enviar convite" busyLabel="A enviar…" disabled={(mode === "new" && !domainReady) || (role === "user" && mode === "none")} onCancel={onCancel} />
    </form>
  )
}

export function MailboxForm({ data, busy, onSubmit, onCancel }: { data: AdminOverview; busy: boolean; onSubmit: Submit; onCancel: () => void }) {
  const domain = data.domain?.domain ?? data.domainName ?? "dominio"
  const domainReady = data.domain?.status === "verified"
  const [localPart, setLocalPart] = useState("")
  const [displayName, setDisplayName] = useState("")

  return (
    <form className="drawer-form" onSubmit={async (event) => { event.preventDefault(); await onSubmit({ localPart, displayName }) }}>
      <div className="drawer-body">
        <label className="field">Endereço
          <AddressInput value={localPart} domain={domain} onChange={setLocalPart} autoFocus />
          <span className="field-help">{domainReady ? "Pode ser pessoal (ana.silva) ou de equipa (geral, vendas)." : data.domainError ?? "O domínio da plataforma ainda não está pronto."}</span>
        </label>
        <label className="field">Nome de apresentação
          <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Ana Silva ou Equipa Comercial" maxLength={120} required />
          <span className="field-help">É o nome que os destinatários vêem no remetente.</span>
        </label>
      </div>
      <DrawerFooter busy={busy} submitLabel="Criar endereço" busyLabel="A criar…" disabled={!domainReady} onCancel={onCancel} />
    </form>
  )
}

export function MemberForm({ data, member, isSelf, busy, onSubmit, onAction, onCancel }: {
  data: AdminOverview
  member: AdminMember
  isSelf: boolean
  busy: boolean
  onSubmit: Submit
  onAction: (action: "suspend" | "restore" | "reset" | "remove") => void
  onCancel: () => void
}) {
  const available = useAvailableMailboxes(data, member.user_id)
  const assigned = data.mailboxes.find((box) => box.assigned_user_id === member.user_id)
  const [role, setRole] = useState(member.role)

  return (
    <form className="drawer-form" onSubmit={async (event) => { event.preventDefault(); await onSubmit(Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>) }}>
      <div className="drawer-body">
        <label className="field">Nome completo<input name="fullName" defaultValue={member.full_name} minLength={2} maxLength={120} required /></label>
        <label className="field">E-mail pessoal<input name="personalEmail" type="email" defaultValue={member.personal_email} required /></label>
        <label className="field">Função
          <select name="role" value={role} onChange={(event) => setRole(event.target.value)} disabled={isSelf}>
            <option value="user">{roleLabel("user")}</option>
            <option value="admin">{roleLabel("admin")}</option>
          </select>
          {isSelf && <input type="hidden" name="role" value={member.role} />}
          {isSelf && <span className="field-help">Não pode alterar a sua própria função.</span>}
        </label>
                <label className="field">Endereço atribuído {role === "admin" ? <span className="muted-inline">(opcional)</span> : null}
          <select name="mailboxId" defaultValue={assigned?.id ?? ""} required={role === "user"}>
            <option value="">{role === "admin" ? "Sem endereço atribuído" : "Seleccionar endereço"}</option>
            {available.map((box) => <option key={box.id} value={box.id}>{box.email}</option>)}
          </select>
          {role === "admin" && <span className="field-help">Opcional: atribua um endereço se este administrador também usar o correio.</span>}
        </label>

        <section className="drawer-section">
          <h3>Acesso</h3>
          <button type="button" className="action-row" disabled={busy} onClick={() => onAction("reset")}>
            <KeyRound aria-hidden="true" /><span><strong>Enviar nova palavra-passe</strong><small>Envia uma ligação segura para {member.personal_email}.</small></span>
          </button>
          {member.status === "active" ? (
            <button type="button" className="action-row danger" disabled={busy || isSelf} onClick={() => onAction("suspend")}>
              <ShieldOff aria-hidden="true" /><span><strong>Suspender acesso</strong><small>{isSelf ? "Não pode suspender a sua própria conta." : "A pessoa deixa de conseguir entrar até ser restaurada."}</small></span>
            </button>
          ) : (
            <button type="button" className="action-row" disabled={busy} onClick={() => onAction("restore")}>
              <ShieldCheck aria-hidden="true" /><span><strong>Restaurar acesso</strong><small>A pessoa volta a conseguir entrar.</small></span>
            </button>
          )}
          <button type="button" className="action-row danger" disabled={busy || isSelf} onClick={() => onAction("remove")}>
            <Trash2 aria-hidden="true" /><span><strong>Remover conta</strong><small>{isSelf ? "Não pode remover a sua própria conta." : "Remove o membro da organização, liberta o endereço e apaga a conta se não pertencer a outra organização."}</small></span>
          </button>
        </section>
      </div>
      <DrawerFooter busy={busy} submitLabel="Guardar alterações" busyLabel="A guardar…" onCancel={onCancel} />
    </form>
  )
}

import { LogOut, Mail } from "lucide-react"
import { initials, type AdminIdentity } from "./admin-types"

export function AdminHeader({ identity, onSignOut }: { identity: AdminIdentity; onSignOut: () => void }) {
  return (
    <header className="platform-topbar">
      <div className="platform-brand">
        <img className="brand-symbol" src="/brand/pinpoint-simbolo-jade.svg" alt="PinPoint" width={19} height={26} />
        <span className="brand-wordmark">PinPoint</span>
        <span className="brand-module">Administração</span>
      </div>
      <div className="org-switcher"><span className="org-dot" aria-hidden="true" />{identity.organizationName}</div>
      <div className="platform-user">
        <a className="quiet-button" href="/mail" title="Abrir correio"><Mail aria-hidden="true" /><span>Correio</span></a>
        <span className="user-avatar">{initials(identity.fullName)}</span>
        <span className="user-meta"><strong>{identity.fullName}</strong><small>{identity.email}</small></span>
        <button type="button" className="quiet-button" onClick={onSignOut} aria-label="Terminar sessão" title="Terminar sessão"><LogOut aria-hidden="true" /><span>Sair</span></button>
      </div>
    </header>
  )
}

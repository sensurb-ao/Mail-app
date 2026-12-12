import { LayoutDashboard, LogOut } from "lucide-react"
import type { InboxIdentity } from "./types"

export function MailHeader({ identity, onSignOut }: { identity: InboxIdentity; onSignOut: () => void }) {
  return (
    <header className="platform-topbar">
      <div className="platform-brand">
        <img className="brand-symbol" src="/brand/pinpoint-simbolo-jade.svg" alt="PinPoint" width={19} height={26} />
        <span className="brand-wordmark">PinPoint</span>
        <span className="brand-module">Correio</span>
      </div>
      <div className="org-switcher"><span className="org-dot" aria-hidden="true" />{identity.organizationName}</div>
      <div className="platform-user">
        {identity.role === "admin" && <a className="quiet-button" href="/admin" title="Abrir administração"><LayoutDashboard aria-hidden="true" /><span>Administração</span></a>}
        <span className="user-avatar">{identity.fullName.slice(0, 1).toUpperCase()}</span>
        <span className="user-meta"><strong>{identity.fullName}</strong><small>{identity.email}</small></span>
        <button type="button" className="quiet-button" onClick={onSignOut} aria-label="Terminar sessão" title="Terminar sessão"><LogOut aria-hidden="true" /><span>Sair</span></button>
      </div>
    </header>
  )
}

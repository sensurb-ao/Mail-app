import type { AdminIdentity } from "./admin-workspace"

export function AdminHeader({ identity, onSignOut }: { identity: AdminIdentity; onSignOut: () => void }) {
  return (
    <header className="platform-topbar">
      <div className="platform-brand">
        <img className="brand-mark small" src="/pinpoint-icon.png" alt="Pinpoint" width={30} height={30} />
        <span>mailroom</span>
        <span className="brand-module">Administração</span>
      </div>
      <div className="org-switcher"><span className="org-dot" aria-hidden="true" />{identity.organizationName}</div>
      <div className="platform-user">
        <span className="user-avatar">{identity.fullName.slice(0, 1).toUpperCase()}</span>
        <span>{identity.fullName}</span>
        <button type="button" className="quiet-button" onClick={onSignOut}>Terminar sessão</button>
      </div>
    </header>
  )
}

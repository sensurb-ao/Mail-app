import type { AdminIdentity } from "./admin-workspace"

export function AdminHeader({ identity, demoMode, onSignOut }: { identity: AdminIdentity; demoMode: boolean; onSignOut: () => void }) {
  return (
    <header className="platform-topbar">
      <div className="platform-brand"><span className="brand-mark" aria-hidden="true">M</span><span>mailroom</span></div>
      <div className="org-switcher"><span className="org-dot" aria-hidden="true" />{identity.organizationName}<span className="role-chip">ADMIN</span></div>
      <div className="platform-user"><span className="user-avatar">{identity.fullName.slice(0, 1).toUpperCase()}</span><span>{identity.fullName}</span><button className="quiet-button" onClick={onSignOut} disabled={demoMode}>Sign out</button></div>
    </header>
  )
}

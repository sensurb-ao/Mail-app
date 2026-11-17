import type { InboxIdentity } from "./types"

export function MailHeader({ identity, demoMode, onSignOut }: { identity: InboxIdentity; demoMode: boolean; onSignOut: () => void }) {
  return (
    <header className="platform-topbar">
      <div className="platform-brand"><span className="brand-mark" aria-hidden="true">M</span><span>mailroom</span></div>
      <div className="org-switcher"><span className="org-dot" aria-hidden="true" />{identity.organizationName}<span className="role-chip">MEMBER</span></div>
      <div className="platform-user"><span className="user-avatar">{identity.fullName.slice(0, 1).toUpperCase()}</span><span>{identity.fullName}</span><button className="quiet-button" onClick={onSignOut} disabled={demoMode}>Sign out</button></div>
    </header>
  )
}

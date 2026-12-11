import type { InboxIdentity } from "./types"

export function MailHeader({ identity, onSignOut }: { identity: InboxIdentity; onSignOut: () => void }) {
  return (
    <header className="platform-topbar">
      <div className="platform-brand">
        <span className="brand-mark" aria-hidden="true">M</span>
        <span>mailroom</span>
        <span className="brand-module">Mail</span>
      </div>
      <div className="org-switcher"><span className="org-dot" aria-hidden="true" />{identity.organizationName}</div>
      <div className="platform-user">
        <span className="user-avatar">{identity.fullName.slice(0, 1).toUpperCase()}</span>
        <span>{identity.fullName}</span>
        <button type="button" className="quiet-button" onClick={onSignOut}>Sign out</button>
      </div>
    </header>
  )
}

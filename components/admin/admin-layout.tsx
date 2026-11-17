import type { ReactNode } from "react"
import type { AdminIdentity } from "./admin-workspace"
import { AdminHeader } from "./admin-header"
import { AdminSidebar } from "./admin-sidebar"

export function AdminLayout({ identity, section, demoMode, onSectionChange, onSignOut, children }: {
  identity: AdminIdentity
  section: string
  demoMode: boolean
  onSectionChange: (section: string) => void
  onSignOut: () => void
  children: ReactNode
}) {
  return (
    <main className={`platform-shell ${demoMode ? "demo-mode" : ""}`}>
      <AdminHeader identity={identity} demoMode={demoMode} onSignOut={onSignOut} />
      {demoMode && <div className="presentation-banner" role="status"><strong>Presentation preview</strong><span>Sample data only. Write actions are disabled; nothing will be saved or sent.</span></div>}
      <div className="platform-layout">
        <AdminSidebar activeSection={section} onSectionChange={onSectionChange} />
        <section className="platform-content">{children}</section>
      </div>
    </main>
  )
}

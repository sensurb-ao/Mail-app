import type { ReactNode } from "react"
import type { AdminIdentity } from "./admin-workspace"
import type { AdminSection } from "./admin-sidebar"
import { AdminHeader } from "./admin-header"
import { AdminSidebar } from "./admin-sidebar"

export function AdminLayout({ identity, section, onSectionChange, onSignOut, children }: {
  identity: AdminIdentity
  section: AdminSection
  onSectionChange: (section: AdminSection) => void
  onSignOut: () => void
  children: ReactNode
}) {
  return (
    <main className="platform-shell admin-workspace">
      <AdminHeader identity={identity} onSignOut={onSignOut} />
      <div className="platform-layout">
        <AdminSidebar activeSection={section} onSectionChange={onSectionChange} />
        <section className="platform-content">{children}</section>
      </div>
    </main>
  )
}

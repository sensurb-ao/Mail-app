import type { ReactNode } from "react"
import type { AdminIdentity, AdminSection } from "./admin-types"
import { AdminHeader } from "./admin-header"
import { AdminSidebar } from "./admin-sidebar"

export function AdminLayout({ identity, section, counts, onSectionChange, onInvite, onSignOut, children }: {
  identity: AdminIdentity
  section: AdminSection
  counts: Partial<Record<AdminSection, number>>
  onSectionChange: (section: AdminSection) => void
  onInvite: () => void
  onSignOut: () => void
  children: ReactNode
}) {
  return (
    <div className="platform-shell admin-workspace">
      <a className="skip-link" href="#main-content">Ir para o conteúdo principal</a>
      <AdminHeader identity={identity} onSignOut={onSignOut} />
      <div className="platform-layout">
        <AdminSidebar activeSection={section} counts={counts} onSectionChange={onSectionChange} onInvite={onInvite} />
        <main id="main-content" className="platform-content" tabIndex={-1}>{children}</main>
      </div>
    </div>
  )
}

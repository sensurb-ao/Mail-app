import { Activity, AtSign, LayoutDashboard, Settings, UserPlus, Users } from "lucide-react"
import { ADMIN_SECTIONS, type AdminSection } from "./admin-types"

const icons = {
  "Visão geral": LayoutDashboard,
  "Pessoas": Users,
  "Endereços": AtSign,
  "Actividade": Activity,
  "Definições": Settings,
}

export function AdminSidebar({ activeSection, counts, onSectionChange, onInvite }: {
  activeSection: AdminSection
  counts: Partial<Record<AdminSection, number>>
  onSectionChange: (section: AdminSection) => void
  onInvite: () => void
}) {
  return (
    <aside className="platform-sidebar" aria-label="Administração da organização">
      <button type="button" className="btn btn-primary sidebar-cta" onClick={onInvite}><UserPlus aria-hidden="true" />Convidar pessoa</button>
      <p className="sidebar-label">ORGANIZAÇÃO</p>
      <nav className="sidebar-nav">
        {ADMIN_SECTIONS.map((section) => {
          const Icon = icons[section]
          const count = counts[section]
          return (
            <button key={section} type="button" className={`platform-nav-item ${activeSection === section ? "active" : ""}`} aria-current={activeSection === section ? "page" : undefined} onClick={() => onSectionChange(section)}>
              <Icon aria-hidden="true" />
              <span>{section}</span>
              {count ? <span className="nav-count">{count}</span> : null}
            </button>
          )
        })}
      </nav>
    </aside>
  )
}

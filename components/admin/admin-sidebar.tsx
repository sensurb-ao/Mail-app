import { Activity, AtSign, Globe, LayoutDashboard, Settings, Users } from "lucide-react"

export const ADMIN_SECTIONS = ["Visão geral", "Domínios", "Endereços de e-mail", "Utilizadores", "Actividade", "Definições"] as const
export type AdminSection = (typeof ADMIN_SECTIONS)[number]

const icons = {
  "Visão geral": LayoutDashboard,
  "Domínios": Globe,
  "Endereços de e-mail": AtSign,
  "Utilizadores": Users,
  "Actividade": Activity,
  "Definições": Settings,
}

export function AdminSidebar({ activeSection, onSectionChange }: { activeSection: AdminSection; onSectionChange: (section: AdminSection) => void }) {
  return (
    <aside className="platform-sidebar" aria-label="Administração da organização">
      <p className="sidebar-label">ORGANIZAÇÃO</p>
      <nav className="sidebar-nav">
        {ADMIN_SECTIONS.map((section) => {
          const Icon = icons[section]
          return (
            <button key={section} type="button" className={`platform-nav-item ${activeSection === section ? "active" : ""}`} aria-current={activeSection === section ? "page" : undefined} onClick={() => onSectionChange(section)}>
              <Icon aria-hidden="true" />
              <span>{section}</span>
            </button>
          )
        })}
      </nav>
    </aside>
  )
}

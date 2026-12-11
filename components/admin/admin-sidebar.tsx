import { Activity, AtSign, Globe, LayoutDashboard, Settings, Users } from "lucide-react"

export const ADMIN_SECTIONS = ["Overview", "Domains", "Email Addresses", "Users", "Activity", "Settings"] as const
export type AdminSection = (typeof ADMIN_SECTIONS)[number]

const icons = {
  Overview: LayoutDashboard,
  Domains: Globe,
  "Email Addresses": AtSign,
  Users: Users,
  Activity: Activity,
  Settings: Settings,
}

export function AdminSidebar({ activeSection, onSectionChange }: { activeSection: AdminSection; onSectionChange: (section: AdminSection) => void }) {
  return (
    <aside className="platform-sidebar" aria-label="Organization administration">
      <p className="sidebar-label">ORGANIZATION</p>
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

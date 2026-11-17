const sections = ["Overview", "Domains", "Email Addresses", "Users", "Activity", "Settings"]

export function AdminSidebar({ activeSection, onSectionChange }: { activeSection: string; onSectionChange: (section: string) => void }) {
  return (
    <aside className="platform-sidebar" aria-label="Administration">
      <p className="sidebar-label">WORKSPACE</p>
      {sections.map((section) => (
        <button key={section} className={`platform-nav-item ${activeSection === section ? "active" : ""}`} onClick={() => onSectionChange(section)}>
          {section}
        </button>
      ))}
      <div className="sidebar-bottom"><span className="status-indicator" />Private organization workspace</div>
    </aside>
  )
}

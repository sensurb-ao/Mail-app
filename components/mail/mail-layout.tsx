import type { ReactNode } from "react"
import type { Folder, InboxIdentity, Mailbox } from "./types"
import { MailHeader } from "./mail-header"
import { MailSidebar } from "./mail-sidebar"

export function MailLayout({ identity, mailbox, folders, activeFolder, unreadCount, demoMode, selected, onSignOut, onCompose, onFolderChange, children }: {
  identity: InboxIdentity
  mailbox: Mailbox
  folders: Folder[]
  activeFolder: string
  unreadCount: number
  demoMode: boolean
  selected: boolean
  onSignOut: () => void
  onCompose: () => void
  onFolderChange: (folderId: string) => void
  children: ReactNode
}) {
  return (
    <main className={`platform-shell inbox-shell ${demoMode ? "demo-mode" : ""}`}>
      <MailHeader identity={identity} demoMode={demoMode} onSignOut={onSignOut} />
      {demoMode && <div className="presentation-banner" role="status"><strong>Presentation preview</strong><span>Sample messages only. Sending, filing, and account actions are disabled.</span></div>}
      <div className="inbox-layout">
        <MailSidebar mailbox={mailbox} folders={folders} activeFolder={activeFolder} unreadCount={unreadCount} demoMode={demoMode} onCompose={onCompose} onFolderChange={onFolderChange} />
        <section className={`inbox-main ${selected ? "message-open" : ""}`}>{children}</section>
      </div>
    </main>
  )
}

import type { Folder, Mailbox } from "./types"
import { MailNavigation } from "./mail-navigation"

export function MailSidebar({ mailbox, folders, activeFolder, unreadCount, demoMode, onCompose, onFolderChange }: {
  mailbox: Mailbox
  folders: Folder[]
  activeFolder: string
  unreadCount: number
  demoMode: boolean
  onCompose: () => void
  onFolderChange: (folderId: string) => void
}) {
  return (
    <aside className="inbox-sidebar" aria-label="Mailbox">
      <button className="primary-action compose-button" onClick={onCompose} disabled={demoMode}>Compose</button>
      <div className="mailbox-identity"><span className="mailbox-icon" aria-hidden="true">@</span><div><strong>{mailbox.display_name}</strong><small>{mailbox.email}</small></div></div>
      <MailNavigation folders={folders} activeFolder={activeFolder} unreadCount={unreadCount} onFolderChange={onFolderChange} />
      <div className="sidebar-bottom"><span className="status-indicator" />Private mailbox</div>
    </aside>
  )
}

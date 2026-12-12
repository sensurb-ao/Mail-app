import { PenLine } from "lucide-react"
import type { Folder, Mailbox } from "./types"
import { MailNavigation } from "./mail-navigation"

export function MailSidebar({ mailbox, folders, activeFolder, unreadCount, onCompose, onFolderChange }: {
  mailbox: Mailbox
  folders: Folder[]
  activeFolder: string
  unreadCount: number
  onCompose: () => void
  onFolderChange: (folderId: string) => void
}) {
  return (
    <aside className="inbox-sidebar" aria-label="Caixa de e-mail">
      <button type="button" className="compose-button" onClick={onCompose}>
        <PenLine aria-hidden="true" /> Escrever
      </button>

      <div className="mailbox-card">
        <span className="mail-avatar" aria-hidden="true">{mailbox.display_name.slice(0, 1).toUpperCase()}</span>
        <div>
          <strong>{mailbox.display_name}</strong>
          <small title={mailbox.email}>{mailbox.email}</small>
        </div>
        <span className="mailbox-status" title="Caixa ativa" aria-label="Caixa ativa" />
      </div>

      <MailNavigation folders={folders} activeFolder={activeFolder} unreadCount={unreadCount} onFolderChange={onFolderChange} />
    </aside>
  )
}

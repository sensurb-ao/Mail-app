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
      <button type="button" className="btn btn-primary compose-button" onClick={onCompose}><PenLine aria-hidden="true" /> Escrever</button>
      <div className="mailbox-identity"><span className="mailbox-icon" aria-hidden="true">@</span><div><strong>{mailbox.display_name}</strong><small>{mailbox.email}</small></div></div>
      <MailNavigation folders={folders} activeFolder={activeFolder} unreadCount={unreadCount} onFolderChange={onFolderChange} />
    </aside>
  )
}

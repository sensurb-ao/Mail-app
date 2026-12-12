import { PenLine } from "lucide-react"
import type { Folder } from "./types"
import { MailNavigation } from "./mail-navigation"

export function MailSidebar({ folders, activeFolder, unreadCount, onCompose, onFolderChange }: {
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

      <MailNavigation folders={folders} activeFolder={activeFolder} unreadCount={unreadCount} onFolderChange={onFolderChange} />
    </aside>
  )
}

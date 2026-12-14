import { PenLine } from "lucide-react"
import type { Folder } from "./types"
import { MailNavigation } from "./mail-navigation"

export function MailSidebar({ folders, activeFolder, unreadCount, trashCount, onCompose, onFolderChange }: {
  folders: Folder[]
  activeFolder: string
  unreadCount: number
  trashCount: number
  onCompose: () => void
  onFolderChange: (folderId: string) => void
}) {
  return (
    <aside className="inbox-sidebar" aria-label="Caixa de e-mail">
      <button type="button" className="compose-button" onClick={onCompose}>
        <PenLine aria-hidden="true" /> Escrever
      </button>

      <MailNavigation folders={folders} activeFolder={activeFolder} unreadCount={unreadCount} trashCount={trashCount} onFolderChange={onFolderChange} />
    </aside>
  )
}

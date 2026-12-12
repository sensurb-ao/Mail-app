import { Archive, FileText, Inbox, Send, ShieldAlert, Star, Trash2 } from "lucide-react"
import type { Folder } from "./types"
import { folderLabel } from "./folder-labels"

const folderIcons: Record<string, typeof Inbox> = {
  inbox: Inbox,
  starred: Star,
  sent: Send,
  drafts: FileText,
  archive: Archive,
  spam: ShieldAlert,
  trash: Trash2,
}

export function MailNavigation({ folders, activeFolder, unreadCount, onFolderChange }: {
  folders: Folder[]
  activeFolder: string
  unreadCount: number
  onFolderChange: (folderId: string) => void
}) {
  return (
    <nav aria-label="Pastas da caixa de e-mail">
      <p className="sidebar-label">PASTAS</p>
      {folders.map((folder) => {
        const Icon = folderIcons[folder.kind] ?? Inbox
        return (
          <button key={folder.id} type="button" className={`platform-nav-item ${activeFolder === folder.id ? "active" : ""}`} aria-current={activeFolder === folder.id ? "page" : undefined} onClick={() => onFolderChange(folder.id)}>
            <Icon aria-hidden="true" />
            <span>{folderLabel(folder)}</span>
            {folder.kind === "inbox" && !!unreadCount && <span className="folder-count">{unreadCount}</span>}
          </button>
        )
      })}
    </nav>
  )
}

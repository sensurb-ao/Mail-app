import type { Folder } from "./types"

export function MailNavigation({ folders, activeFolder, unreadCount, onFolderChange }: {
  folders: Folder[]
  activeFolder: string
  unreadCount: number
  onFolderChange: (folderId: string) => void
}) {
  return (
    <nav aria-label="Mailbox folders">
      <p className="sidebar-label">MAILBOX</p>
      {folders.map((folder) => (
        <button key={folder.id} className={`platform-nav-item ${activeFolder === folder.id ? "active" : ""}`} onClick={() => onFolderChange(folder.id)}>
          <span>{folder.name}</span>{folder.kind === "inbox" && <span className="folder-count">{unreadCount || ""}</span>}
        </button>
      ))}
    </nav>
  )
}

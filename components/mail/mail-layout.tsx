import type { ReactNode } from "react"
import type { Folder, InboxIdentity, Mailbox } from "./types"
import { MailHeader } from "./mail-header"
import { MailSidebar } from "./mail-sidebar"

export function MailLayout({ identity, mailbox, folders, activeFolder, unreadCount, selected, onSignOut, onCompose, onFolderChange, children }: {
  identity: InboxIdentity
  mailbox: Mailbox
  folders: Folder[]
  activeFolder: string
  unreadCount: number
  selected: boolean
  onSignOut: () => void
  onCompose: () => void
  onFolderChange: (folderId: string) => void
  children: ReactNode
}) {
  return (
    <main className="platform-shell mail-workspace">
      <MailHeader identity={identity} onSignOut={onSignOut} />
      <div className="inbox-layout">
        <MailSidebar mailbox={mailbox} folders={folders} activeFolder={activeFolder} unreadCount={unreadCount} onCompose={onCompose} onFolderChange={onFolderChange} />
        <section className={`inbox-main ${selected ? "message-open" : ""}`}>{children}</section>
      </div>
    </main>
  )
}

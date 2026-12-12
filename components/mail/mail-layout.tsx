"use client"

import { useState, type ReactNode } from "react"
import type { Folder, InboxIdentity } from "./types"
import { MailHeader } from "./mail-header"
import { MailSidebar } from "./mail-sidebar"

export function MailLayout({ identity, folders, activeFolder, unreadCount, selected, query, syncing, onQueryChange, onSync, onOpenSettings, onSignOut, onCompose, onFolderChange, children }: {
  identity: InboxIdentity
  folders: Folder[]
  activeFolder: string
  unreadCount: number
  selected: boolean
  query: string
  syncing: boolean
  onQueryChange: (value: string) => void
  onSync: () => void
  onOpenSettings: () => void
  onSignOut: () => void
  onCompose: () => void
  onFolderChange: (folderId: string) => void
  children: ReactNode
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true)

  return (
    <main className={`platform-shell mail-workspace ${sidebarOpen ? "" : "sidebar-collapsed"}`}>
      <MailHeader
        identity={identity}
        query={query}
        syncing={syncing}
        onQueryChange={onQueryChange}
        onSync={onSync}
        onToggleSidebar={() => setSidebarOpen((value) => !value)}
        onOpenSettings={onOpenSettings}
        onSignOut={onSignOut}
      />
      <div className="inbox-layout">
        <MailSidebar
          folders={folders}
          activeFolder={activeFolder}
          unreadCount={unreadCount}
          onCompose={onCompose}
          onFolderChange={onFolderChange}
        />
        <section className={`inbox-main ${selected ? "message-open" : ""}`}>{children}</section>
      </div>
    </main>
  )
}

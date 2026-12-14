"use client"

import { useState, type ReactNode } from "react"
import type { Folder, InboxIdentity } from "./types"
import { MailHeader } from "./mail-header"
import { MailSidebar } from "./mail-sidebar"

export function MailLayout({ identity, folders, activeFolder, unreadCount, trashCount, selected, query, syncing, onQueryChange, onSync, onOpenSettings, onSignOut, onCompose, onFolderChange, children }: {
  identity: InboxIdentity
  folders: Folder[]
  activeFolder: string
  unreadCount: number
  trashCount: number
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
    <div className={`platform-shell mail-workspace ${sidebarOpen ? "" : "sidebar-collapsed"}`}>
      <a className="skip-link" href="#main-content">Ir para o conteúdo principal</a>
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
          trashCount={trashCount}
          onCompose={onCompose}
          onFolderChange={onFolderChange}
        />
        <main id="main-content" className={`inbox-main ${selected ? "message-open" : ""}`} tabIndex={-1}>{children}</main>
      </div>
    </div>
  )
}

"use client"

import { useEffect, useRef, useState } from "react"
import { LayoutDashboard, LogOut, Menu, RefreshCw, Search, Settings, X } from "lucide-react"
import type { InboxIdentity } from "./types"

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?"
}

function Avatar({ name, url }: { name: string; url?: string | null }) {
  if (url) return <img src={url} alt="" className="user-avatar user-avatar-image" />
  return <span className="user-avatar">{initials(name)}</span>
}

export function MailHeader({ identity, query, syncing, onQueryChange, onSync, onToggleSidebar, onOpenSettings, onSignOut }: {
  identity: InboxIdentity
  query: string
  syncing: boolean
  onQueryChange: (value: string) => void
  onSync: () => void
  onToggleSidebar: () => void
  onOpenSettings: () => void
  onSignOut: () => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    function onPointerDown(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [menuOpen])

  return (
    <header className="mail-topbar">
      <div className="mail-topbar-brand">
        <button type="button" className="mail-topbar-icon" onClick={onToggleSidebar} aria-label="Mostrar ou ocultar pastas" title="Pastas">
          <Menu aria-hidden="true" />
        </button>
        <a className="mail-logo" href="/mail" aria-label="PinPoint Correio">
          <img src="/brand/pinpoint-simbolo-jade.svg" alt="" width={22} height={30} />
          <span>Correio</span>
        </a>
      </div>

      <label className="mail-topbar-search">
        <Search aria-hidden="true" />
        <span className="sr-only">Pesquisar no correio</span>
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Pesquisar no correio"
          autoComplete="off"
        />
        {!!query && (
          <button type="button" className="mail-topbar-clear" onClick={() => onQueryChange("")} aria-label="Limpar pesquisa">
            <X aria-hidden="true" />
          </button>
        )}
      </label>

      <div className="mail-topbar-actions">
        <button type="button" className="mail-topbar-icon" onClick={onSync} disabled={syncing} title="Sincronizar agora" aria-label="Sincronizar agora">
          <RefreshCw aria-hidden="true" className={syncing ? "spin" : ""} />
        </button>
        {identity.role === "admin" && (
          <a className="mail-topbar-icon" href="/admin" title="Administração" aria-label="Abrir administração">
            <LayoutDashboard aria-hidden="true" />
          </a>
        )}
        <div className="mail-account" ref={menuRef}>
          <button
            ref={triggerRef}
            type="button"
            className={`mail-account-trigger ${menuOpen ? "open" : ""}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="Conta"
            onClick={() => setMenuOpen((value) => !value)}
          >
            <Avatar name={identity.fullName} url={identity.avatarUrl} />
          </button>
          {menuOpen && (
            <div className="mail-account-menu" role="menu">
              <div className="mail-account-card">
                <Avatar name={identity.fullName} url={identity.avatarUrl} />
                <div>
                  <strong>{identity.fullName}</strong>
                  <small>{identity.email}</small>
                  <small className="mail-account-org">{identity.organizationName}</small>
                </div>
              </div>
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onOpenSettings() }}>
                <Settings aria-hidden="true" /> Definições
              </button>
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onSignOut() }}>
                <LogOut aria-hidden="true" /> Terminar sessão
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

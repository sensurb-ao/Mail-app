"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { FormEvent, MouseEvent } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { RefreshCw, Search } from "lucide-react"
import { MailComposer } from "./mail-composer"
import { MailLayout } from "./mail-layout"
import { MessageList } from "./message-list"
import { MessageReader } from "./message-reader"
import { folderLabel } from "./folder-labels"
import type { Attachment, Composer, Email, Folder, InboxIdentity, Mailbox } from "./types"

const AUTO_SYNC_MS = 60_000

type InboxPayload = {
  folders: Folder[]
  activeFolderId: string
  emails: Email[]
  unreadCount: number
}

export function UserInbox({ identity, mailbox }: { identity: InboxIdentity; mailbox: Mailbox }) {
  const router = useRouter()
  const [folderId, setFolderId] = useState("")
  const [selected, setSelected] = useState<Email | null>(null)
  const [composeOpen, setComposeOpen] = useState(false)
  const [composer, setComposer] = useState<Composer>({})
  const [query, setQuery] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncedAt, setSyncedAt] = useState<Date | null>(null)
  const syncingRef = useRef(false)

  const { data, error, isLoading, mutate } = useSWR<InboxPayload>(["mail-inbox", mailbox.id, folderId], async () => {
    const response = await fetch(`/api/mail/inbox${folderId ? `?folder=${encodeURIComponent(folderId)}` : ""}`, { cache: "no-store" })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar a caixa de e-mail.")
    return result as InboxPayload
  }, { refreshInterval: AUTO_SYNC_MS, keepPreviousData: true })

  const folders = data?.folders ?? []
  const emails = data?.emails ?? []
  const activeFolder = data?.activeFolderId ?? folderId
  const currentFolder = folders.find((folder) => folder.id === activeFolder)
  const unreadCount = data?.unreadCount ?? 0

  const { data: attachments = [] } = useSWR<Attachment[]>(selected ? ["mail-attachments", mailbox.id, selected.id] : null, async () => {
    const response = await fetch(`/api/mail/messages/${selected!.id}`, { cache: "no-store" })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar os anexos.")
    return (result.attachments ?? []) as Attachment[]
  })

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return emails
    return emails.filter((email) => `${email.subject} ${email.sender_email} ${email.recipients?.join(" ") ?? ""} ${email.body_text}`.toLowerCase().includes(needle))
  }, [emails, query])

  const syncMailbox = useCallback(async (silent = false) => {
    if (syncingRef.current) return
    syncingRef.current = true
    setSyncing(true)
    try {
      const response = await fetch("/api/mail/sync", { method: "POST" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (!silent) setNotice(result.error || "Não foi possível sincronizar o correio recebido.")
        return
      }
      setSyncedAt(new Date())
      const imported = Number(result.imported || 0)
      if (imported > 0) {
        setNotice(imported === 1 ? "1 nova mensagem recebida." : `${imported} novas mensagens recebidas.`)
        await mutate()
      } else if (!silent) {
        setNotice("A caixa está atualizada.")
      }
    } catch {
      if (!silent) setNotice("Não foi possível contactar o serviço de correio.")
    } finally {
      syncingRef.current = false
      setSyncing(false)
    }
  }, [mutate])

  useEffect(() => {
    if (currentFolder?.kind !== "inbox") return
    void syncMailbox(true)
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void syncMailbox(true)
    }, AUTO_SYNC_MS)
    function onVisibilityChange() {
      if (document.visibilityState === "visible") void syncMailbox(true)
    }
    document.addEventListener("visibilitychange", onVisibilityChange)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [currentFolder?.kind, syncMailbox])

  function openComposer(initial: Composer = {}) {
    setComposer(initial)
    setComposeOpen(true)
  }

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    form.set("mailboxId", mailbox.id)
    if (composer.emailId) form.set("emailId", composer.emailId)
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch("/api/mail/send", { method: "POST", body: form })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Não foi possível enviar a mensagem.")
      setComposeOpen(false)
      setComposer({})
      setNotice("Mensagem enviada.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Não foi possível enviar a mensagem.")
    } finally {
      setBusy(false)
    }
  }

  async function saveDraft(event: MouseEvent<HTMLButtonElement>) {
    const formElement = event.currentTarget.closest("form")
    if (!formElement) return
    const form = new FormData(formElement)
    form.set("mailboxId", mailbox.id)
    if (composer.emailId) form.set("emailId", composer.emailId)
    setBusy(true)
    try {
      const response = await fetch("/api/mail/drafts", { method: "POST", body: form })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Não foi possível guardar o rascunho.")
      setComposer({ ...composer, emailId: result.id })
      setNotice("Rascunho guardado.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Não foi possível guardar o rascunho.")
    } finally {
      setBusy(false)
    }
  }

  async function patchMessage(id: string, body: Record<string, unknown>) {
    const response = await fetch(`/api/mail/messages/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(result.error || "Não foi possível actualizar a mensagem.")
  }

  async function selectEmail(email: Email) {
    setSelected(email)
    if (email.is_read) return
    try {
      await patchMessage(email.id, { action: "read" })
      setSelected({ ...email, is_read: true })
      await mutate()
    } catch {
      setNotice("Não foi possível marcar a mensagem como lida.")
    }
  }

  async function toggleStar(email: Email) {
    const next = !email.is_starred
    try {
      await patchMessage(email.id, { action: "star", starred: next })
      if (selected?.id === email.id) setSelected({ ...email, is_starred: next })
      await mutate()
    } catch {
      setNotice("Não foi possível actualizar a mensagem.")
    }
  }

  async function moveMessage(kind: "archive" | "spam" | "trash") {
    if (!selected) return
    try {
      await patchMessage(selected.id, { action: "move", folder: kind })
      setSelected(null)
      setNotice(`Mensagem movida para ${ {archive:"arquivo",spam:"spam",trash:"lixo"}[kind] || kind }.`)
      await mutate()
    } catch {
      setNotice("Não foi possível mover a mensagem.")
    }
  }

  async function signOut() {
    await fetch("/auth/signout", { method: "POST" })
    router.refresh()
  }

  const displayBody = selected?.body_text || selected?.body_html?.replace(/<[^>]*>/g, " ") || "Esta mensagem não tem conteúdo de texto."
  const folderName = currentFolder ? folderLabel(currentFolder) : "Entrada"
  const syncLabel = syncing
    ? "A sincronizar com o servidor…"
    : syncedAt
      ? `Atualizado às ${syncedAt.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}`
      : "Receção automática ativa"

  return (
    <MailLayout
      identity={identity}
      mailbox={mailbox}
      folders={folders}
      activeFolder={activeFolder}
      unreadCount={unreadCount}
      selected={Boolean(selected)}
      onSignOut={signOut}
      onCompose={() => openComposer()}
      onFolderChange={(id) => { setFolderId(id); setSelected(null); setNotice("") }}
    >
      <div className="mail-toolbar">
        <div className="mail-toolbar-heading">
          <p className="eyebrow">{mailbox.email}</p>
          <div className="mail-title-line">
            <h1>{folderName}</h1>
            <span className="mail-count">{visible.length}</span>
          </div>
          <p className={`mail-sync-line ${syncing ? "syncing" : ""}`}><span className="mail-sync-dot" aria-hidden="true" />{syncLabel}</p>
        </div>
        <div className="mail-toolbar-actions">
          <label className="search-box mail-search">
            <Search aria-hidden="true" />
            <span className="sr-only">Pesquisar mensagens</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar mensagens" />
          </label>
          <button type="button" className="mail-icon-button" onClick={() => syncMailbox(false)} disabled={syncing} title="Sincronizar agora" aria-label="Sincronizar agora">
            <RefreshCw aria-hidden="true" className={syncing ? "spin" : ""} />
          </button>
        </div>
      </div>

      {notice && <p className="inline-notice" role="status">{notice}</p>}

      <div className={`mail-panes ${selected ? "has-selected" : ""}`}>
        <MessageList emails={visible} selectedId={selected?.id ?? null} isLoading={isLoading && !data} error={!data ? error : undefined} folderName={folderName} mailboxEmail={mailbox.email} onSelect={selectEmail} onToggleStar={toggleStar} />
        <MessageReader selected={selected} attachments={attachments} mailbox={mailbox} displayBody={displayBody} onBack={() => setSelected(null)} onMove={moveMessage} onToggleStar={toggleStar} onOpenComposer={openComposer} />
      </div>

      <MailComposer open={composeOpen} composer={composer} mailbox={mailbox} busy={busy} onClose={() => setComposeOpen(false)} onSubmit={submitMessage} onSaveDraft={saveDraft} />
    </MailLayout>
  )
}

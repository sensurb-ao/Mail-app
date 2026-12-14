"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { FormEvent, MouseEvent } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { Filter, Info, Trash2 } from "lucide-react"
import { ToastRegion, useToast } from "@/components/shared/toast"
import { filterEmails } from "@/lib/mail-filters"
import { createClient } from "@/lib/supabase/client"
import { MailComposer } from "./mail-composer"
import { MailLayout } from "./mail-layout"
import { MailSettingsDrawer } from "./mail-settings"
import { MessageList } from "./message-list"
import { MessageReader } from "./message-reader"
import { folderLabel } from "./folder-labels"
import type { Attachment, Composer, Email, Folder, InboxIdentity, Mailbox, MailSettings } from "./types"

const AUTO_SYNC_MS = 60_000

type InboxPayload = {
  folders: Folder[]
  activeFolderId: string
  emails: Email[]
  unreadCount: number
  trashCount: number
}

export function UserInbox({ identity: initialIdentity, mailbox: initialMailbox }: { identity: InboxIdentity; mailbox: Mailbox }) {
  const router = useRouter()
  const { toast, show, dismiss } = useToast()
  const [identity, setIdentity] = useState(initialIdentity)
  const [mailbox, setMailbox] = useState(initialMailbox)
  const [folderId, setFolderId] = useState("")
  const [selected, setSelected] = useState<Email | null>(null)
  const [composeOpen, setComposeOpen] = useState(false)
  const [composer, setComposer] = useState<Composer>({})
  const [query, setQuery] = useState("")
  const [emailFilter, setEmailFilter] = useState("")
  const [emailScope, setEmailScope] = useState<"any" | "from" | "to">("any")
  const [busy, setBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncedAt, setSyncedAt] = useState<Date | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsBusy, setSettingsBusy] = useState(false)
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const syncingRef = useRef(false)

  useEffect(() => {
    setIdentity(initialIdentity)
  }, [initialIdentity])

  useEffect(() => {
    setMailbox(initialMailbox)
  }, [initialMailbox])

  const { data: settings, mutate: mutateSettings } = useSWR<MailSettings>(settingsOpen ? "mail-settings" : null, async () => {
    const response = await fetch("/api/mail/settings", { cache: "no-store" })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar as definições.")
    return result as MailSettings
  })

  const settingsFallback = useMemo<MailSettings>(() => ({
    fullName: identity.fullName,
    email: identity.email,
    mailboxEmail: mailbox.email,
    displayName: mailbox.display_name,
    signatureHtml: mailbox.signature_html ?? "",
    signatureText: mailbox.signature_text ?? "",
    avatarUrl: identity.avatarUrl ?? null,
    organizationName: identity.organizationName,
  }), [
    identity.fullName,
    identity.email,
    identity.avatarUrl,
    identity.organizationName,
    mailbox.email,
    mailbox.display_name,
    mailbox.signature_html,
    mailbox.signature_text,
  ])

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
  const trashCount = data?.trashCount ?? 0

  const { data: attachments = [] } = useSWR<Attachment[]>(selected ? ["mail-attachments", mailbox.id, selected.id] : null, async () => {
    const response = await fetch(`/api/mail/messages/${selected!.id}`, { cache: "no-store" })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar os anexos.")
    return (result.attachments ?? []) as Attachment[]
  })

  const visible = useMemo(() => filterEmails(emails, query, emailFilter, emailScope), [emails, emailFilter, emailScope, query])

  const hasFilters = Boolean(query.trim() || emailFilter.trim())

  const syncMailbox = useCallback(async (silent = false) => {
    if (syncingRef.current) return
    syncingRef.current = true
    setSyncing(true)
    try {
      const response = await fetch("/api/mail/sync", { method: "POST" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (!silent) show({ tone: "error", message: result.error || "Não foi possível sincronizar o correio recebido." })
        return
      }
      setSyncedAt(new Date())
      const imported = Number(result.imported || 0)
      if (imported > 0) {
        show({ tone: "success", message: imported === 1 ? "1 nova mensagem recebida." : `${imported} novas mensagens recebidas.` })
        await mutate()
      } else if (!silent) {
        show({ tone: "success", message: "A caixa está atualizada." })
      }
    } catch {
      if (!silent) show({ tone: "error", message: "Não foi possível contactar o serviço de correio." })
    } finally {
      syncingRef.current = false
      setSyncing(false)
    }
  }, [mutate, show])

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
    try {
      const response = await fetch("/api/mail/send", { method: "POST", body: form })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Não foi possível enviar a mensagem.")
      setComposeOpen(false)
      setComposer({})
      show({ tone: "success", message: "Mensagem enviada." })
      await mutate()
    } catch (cause) {
      show({ tone: "error", message: cause instanceof Error ? cause.message : "Não foi possível enviar a mensagem." })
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
      show({ tone: "success", message: "Rascunho guardado." })
      await mutate()
    } catch (cause) {
      show({ tone: "error", message: cause instanceof Error ? cause.message : "Não foi possível guardar o rascunho." })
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
      show({ tone: "error", message: "Não foi possível marcar a mensagem como lida." })
    }
  }

  async function toggleStar(email: Email) {
    const next = !email.is_starred
    try {
      await patchMessage(email.id, { action: "star", starred: next })
      if (selected?.id === email.id) setSelected({ ...email, is_starred: next })
      await mutate()
    } catch {
      show({ tone: "error", message: "Não foi possível actualizar a mensagem." })
    }
  }

  async function moveMessage(kind: "archive" | "spam") {
    if (!selected) return
    const labels = { archive: "arquivo", spam: "spam" } as const
    try {
      await patchMessage(selected.id, { action: "move", folder: kind })
      setSelected(null)
      show({ tone: "success", message: `Mensagem movida para ${labels[kind]}.` })
      await mutate()
    } catch {
      show({ tone: "error", message: "Não foi possível mover a mensagem." })
    }
  }

  async function trashEmail(email: Email) {
    try {
      await patchMessage(email.id, { action: "trash" })
      if (selected?.id === email.id) setSelected(null)
      show({ tone: "success", message: "Mensagem movida para o lixo. Será eliminada automaticamente após 30 dias." })
      await mutate()
    } catch (cause) {
      show({ tone: "error", message: cause instanceof Error ? cause.message : "Não foi possível mover a mensagem para o lixo." })
    }
  }

  async function restoreEmail(email: Email) {
    try {
      await patchMessage(email.id, { action: "restore" })
      if (selected?.id === email.id) setSelected(null)
      show({ tone: "success", message: "Mensagem restaurada." })
      await mutate()
    } catch (cause) {
      show({ tone: "error", message: cause instanceof Error ? cause.message : "Não foi possível restaurar a mensagem." })
    }
  }

  async function deleteForever(email: Email) {
    if (!window.confirm(`Eliminar definitivamente "${email.subject || "(sem assunto)"}"? Esta acção não pode ser anulada.`)) return
    try {
      const response = await fetch(`/api/mail/messages/${email.id}`, { method: "DELETE" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Não foi possível eliminar a mensagem.")
      if (selected?.id === email.id) setSelected(null)
      show({ tone: "success", message: "Mensagem eliminada definitivamente." })
      await mutate()
    } catch (cause) {
      show({ tone: "error", message: cause instanceof Error ? cause.message : "Não foi possível eliminar a mensagem." })
    }
  }

  async function emptyTrashFolder() {
    if (!window.confirm("Eliminar definitivamente todas as mensagens no lixo? Esta acção não pode ser anulada.")) return
    try {
      const response = await fetch("/api/mail/trash", { method: "DELETE" })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Não foi possível esvaziar o lixo.")
      setSelected(null)
      show({ tone: "success", message: result.deleted ? `${result.deleted} mensagem(ns) eliminada(s).` : "O lixo já estava vazio." })
      await mutate()
    } catch (cause) {
      show({ tone: "error", message: cause instanceof Error ? cause.message : "Não foi possível esvaziar o lixo." })
    }
  }

  function filterByEmail(address: string, scope: "from" | "to") {
    const value = (address.match(/<([^>]+)>/)?.[1] ?? address).trim()
    if (!value) return
    setEmailScope(scope)
    setEmailFilter(value)
    setSelected(null)
  }

  async function signOut() {
    await fetch("/auth/signout", { method: "POST" })
    window.location.assign("/")
  }

  async function saveSettings(form: FormData) {
    setSettingsBusy(true)
    setSettingsError(null)
    try {
      const response = await fetch("/api/mail/settings", { method: "PATCH", body: form })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Não foi possível guardar as definições.")
      setIdentity((current) => ({
        ...current,
        fullName: result.fullName ?? current.fullName,
        avatarUrl: result.avatarUrl ?? null,
      }))
      setMailbox((current) => ({
        ...current,
        display_name: result.displayName ?? current.display_name,
        signature_html: result.signatureHtml ?? "",
        signature_text: result.signatureText ?? "",
      }))
      await mutateSettings()
      await createClient().auth.refreshSession().catch(() => undefined)
      setSettingsOpen(false)
      show({ tone: "success", message: "Definições atualizadas." })
      router.refresh()
      return true
    } catch (cause) {
      setSettingsError(cause instanceof Error ? cause.message : "Não foi possível guardar as definições.")
      return false
    } finally {
      setSettingsBusy(false)
    }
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
      folders={folders}
      activeFolder={activeFolder}
      unreadCount={unreadCount}
      trashCount={trashCount}
      selected={Boolean(selected)}
      query={query}
      syncing={syncing}
      onQueryChange={setQuery}
      onSync={() => syncMailbox(false)}
      onOpenSettings={() => { setSettingsError(null); setSettingsOpen(true) }}
      onSignOut={signOut}
      onCompose={() => openComposer()}
      onFolderChange={(id) => { setFolderId(id); setSelected(null) }}
    >
      <div className="mail-toolbar">
        <div className="mail-toolbar-heading">
          <div className="mail-title-line">
            <h1>{folderName}</h1>
            <span className="mail-count">{visible.length}</span>
          </div>
          <p className={`mail-sync-line ${syncing ? "syncing" : ""}`}><span className="mail-sync-dot" aria-hidden="true" />{syncLabel}</p>
        </div>
      </div>

      <div className="mail-filterbar" role="search" aria-label="Filtrar mensagens por e-mail">
        <label className="mail-filter-field">
          <Filter aria-hidden="true" />
          <span className="sr-only">Filtrar por e-mail</span>
          <input
            value={emailFilter}
            onChange={(event) => setEmailFilter(event.target.value)}
            placeholder="Filtrar por e-mail"
            autoComplete="off"
            type="search"
          />
        </label>
        <select value={emailScope} onChange={(event) => setEmailScope(event.target.value as "any" | "from" | "to")} aria-label="Campo do filtro de e-mail">
          <option value="any">De ou para</option>
          <option value="from">De</option>
          <option value="to">Para</option>
        </select>
        {!!emailFilter.trim() && (
          <button type="button" className="link-action mail-filter-clear" onClick={() => setEmailFilter("")}>Limpar filtro</button>
        )}
        <span className="mail-filter-summary">{hasFilters ? `${visible.length} de ${emails.length}` : `${emails.length} mensagem${emails.length === 1 ? "" : "s"}`}</span>
        {currentFolder?.kind === "trash" && trashCount > 0 && (
          <button type="button" className="btn btn-secondary mail-empty-trash" onClick={emptyTrashFolder}>
            <Trash2 aria-hidden="true" /> Esvaziar lixo
          </button>
        )}
      </div>

      {currentFolder?.kind === "trash" && (
        <p className="mail-trash-note"><Info aria-hidden="true" /> As mensagens no lixo são eliminadas automaticamente após 30 dias.</p>
      )}

      {error && !data && (
        <p className="inline-error" role="alert">
          {error.message}{" "}
          <button type="button" className="link-action" onClick={() => mutate()}>Tentar novamente</button>
        </p>
      )}

      <div className={`mail-panes ${selected ? "has-selected" : ""}`}>
        <MessageList
          emails={visible}
          selectedId={selected?.id ?? null}
          isLoading={isLoading && !data}
          error={!data ? error : undefined}
          folderName={folderName}
          folderKind={currentFolder?.kind ?? "inbox"}
          mailboxEmail={mailbox.email}
          hasFilters={hasFilters}
          onSelect={selectEmail}
          onToggleStar={toggleStar}
          onTrash={trashEmail}
          onRestore={restoreEmail}
          onDeleteForever={deleteForever}
          onClearFilters={() => { setQuery(""); setEmailFilter("") }}
          onCompose={() => openComposer()}
        />
        <MessageReader
          selected={selected}
          attachments={attachments}
          mailbox={mailbox}
          displayBody={displayBody}
          isTrashed={currentFolder?.kind === "trash"}
          onBack={() => setSelected(null)}
          onMove={moveMessage}
          onTrash={trashEmail}
          onRestore={restoreEmail}
          onDeleteForever={deleteForever}
          onToggleStar={toggleStar}
          onFilterByEmail={filterByEmail}
          onOpenComposer={openComposer}
        />
      </div>

      <MailComposer
        open={composeOpen}
        composer={composer}
        mailbox={mailbox}
        busy={busy}
        onClose={() => { setComposeOpen(false); setComposer({}) }}
        onSubmit={submitMessage}
        onSaveDraft={saveDraft}
      />
      <MailSettingsDrawer
        open={settingsOpen}
        initial={settings ?? settingsFallback}
        busy={settingsBusy}
        error={settingsError}
        onClose={() => setSettingsOpen(false)}
        onSave={saveSettings}
      />
      <ToastRegion toast={toast} onDismiss={dismiss} />
    </MailLayout>
  )
}

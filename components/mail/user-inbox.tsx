"use client"

import { useMemo, useState } from "react"
import type { FormEvent, MouseEvent } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { Search } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { MailComposer } from "./mail-composer"
import { MailLayout } from "./mail-layout"
import { MessageList } from "./message-list"
import { MessageReader } from "./message-reader"
import type { Attachment, Composer, Email, Folder, InboxIdentity, Mailbox } from "./types"

const client = createClient()

export function UserInbox({ identity, mailbox }: { identity: InboxIdentity; mailbox: Mailbox }) {
  const router = useRouter()
  const [folderId, setFolderId] = useState("")
  const [selected, setSelected] = useState<Email | null>(null)
  const [composeOpen, setComposeOpen] = useState(false)
  const [composer, setComposer] = useState<Composer>({})
  const [query, setQuery] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)

  const { data: folders = [] } = useSWR<Folder[]>(["mail-folders", mailbox.id], async () => {
    const { data, error } = await client.from("email_folders").select("id,name,kind").eq("mailbox_id", mailbox.id).order("created_at")
    if (error) throw error
    return data ?? []
  })
  const activeFolder = folderId || folders.find((folder) => folder.kind === "inbox")?.id || ""
  const currentFolder = folders.find((folder) => folder.id === activeFolder)
  const { data: emails = [], error, isLoading, mutate } = useSWR<Email[]>(activeFolder ? ["mail-emails", mailbox.id, activeFolder, currentFolder?.kind] : null, async () => {
    let request = client.from("emails").select("id,sender_email,recipients,subject,body_text,body_html,direction,status,is_read,is_starred,created_at,thread_id").eq("mailbox_id", mailbox.id)
    request = currentFolder?.kind === "starred" ? request.eq("is_starred", true) : request.eq("folder_id", activeFolder)
    const { data, error } = await request.order("created_at", { ascending: false }).limit(100)
    if (error) throw error
    return data ?? []
  })
  const { data: attachments = [] } = useSWR<Attachment[]>(selected ? ["mail-attachments", selected.id] : null, async () => {
    const { data, error } = await client.from("email_attachments").select("id,file_name,content_type,size_bytes").eq("email_id", selected!.id).order("created_at")
    if (error) throw error
    return data ?? []
  })
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return emails
    return emails.filter((email) => `${email.subject} ${email.sender_email} ${email.body_text}`.toLowerCase().includes(needle))
  }, [emails, query])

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

  async function selectEmail(email: Email) {
    setSelected(email)
    if (email.is_read) return
    const { error: updateError } = await client.from("emails").update({ is_read: true }).eq("id", email.id)
    if (updateError) return
    setSelected({ ...email, is_read: true })
    await mutate()
  }

  async function toggleStar(email: Email) {
    const next = !email.is_starred
    const { error: updateError } = await client.from("emails").update({ is_starred: next }).eq("id", email.id)
    if (updateError) { setNotice("Não foi possível actualizar a mensagem."); return }
    await mutate()
    if (selected?.id === email.id) setSelected({ ...email, is_starred: next })
  }

  async function moveMessage(kind: "archive" | "spam" | "trash") {
    if (!selected) return
    const folder = folders.find((item) => item.kind === kind)
    if (!folder) return
    const { error: updateError } = await client.from("emails").update({ folder_id: folder.id }).eq("id", selected.id)
    if (updateError) { setNotice("Não foi possível mover a mensagem."); return }
    setSelected(null)
    setNotice(`Mensagem movida para ${ {archive:"arquivo",spam:"spam",trash:"lixo"}[kind] || kind }.`)
    await mutate()
  }

  async function signOut() {
    await fetch("/auth/signout", { method: "POST" })
    router.refresh()
  }

  const displayBody = selected?.body_text || selected?.body_html?.replace(/<[^>]*>/g, " ") || "Esta mensagem não tem conteúdo de texto."
  const folderName = currentFolder?.name || "Entrada"
  const unreadCount = emails.filter((email) => !email.is_read).length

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
      onFolderChange={(id) => { setFolderId(id); setSelected(null) }}
    >
      <div className="inbox-toolbar">
        <div><p className="eyebrow">A SUA CAIXA DE E-MAIL</p><h1>{folderName}</h1></div>
        <label className="search-box"><Search aria-hidden="true" /><span className="sr-only">Pesquisar mensagens</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar mensagens" /></label>
      </div>
      {notice && <p className="inline-notice" role="status">{notice}</p>}
      <div className={`message-columns ${selected ? "has-selected" : ""}`}>
        <MessageList emails={visible} selectedId={selected?.id ?? null} isLoading={isLoading} error={error} folderName={folderName} mailboxEmail={mailbox.email} onSelect={selectEmail} onToggleStar={toggleStar} />
        <MessageReader selected={selected} attachments={attachments} mailbox={mailbox} displayBody={displayBody} onBack={() => setSelected(null)} onMove={moveMessage} onToggleStar={toggleStar} onOpenComposer={openComposer} />
      </div>
      <MailComposer open={composeOpen} composer={composer} mailbox={mailbox} busy={busy} onClose={() => setComposeOpen(false)} onSubmit={submitMessage} onSaveDraft={saveDraft} />
    </MailLayout>
  )
}

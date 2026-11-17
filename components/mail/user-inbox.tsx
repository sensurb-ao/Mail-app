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
export type { Attachment, Email, Folder, InboxIdentity, Mailbox } from "./types"

const client = createClient()

export function UserInbox({ identity, mailbox, demoMode = false, demoFolders, demoEmails, demoAttachments }: { identity: InboxIdentity; mailbox: Mailbox; demoMode?: boolean; demoFolders?: Folder[]; demoEmails?: Email[]; demoAttachments?: Attachment[] }) {
  const router = useRouter()
  const [folderId, setFolderId] = useState("")
  const [selected, setSelected] = useState<Email | null>(null)
  const [composeOpen, setComposeOpen] = useState(false)
  const [composer, setComposer] = useState<Composer>({})
  const [query, setQuery] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const { data: fetchedFolders = [] } = useSWR<Folder[]>(demoMode ? null : ["mail-folders", mailbox.id], async () => {
    const { data, error } = await client.from("email_folders").select("id,name,kind").eq("mailbox_id", mailbox.id).order("created_at")
    if (error) throw error
    return data ?? []
  }, { fallbackData: demoMode ? demoFolders : undefined, revalidateOnFocus: !demoMode })
  const folders = demoMode ? demoFolders ?? [] : fetchedFolders
  const activeFolder = folderId || folders.find((folder) => folder.kind === "inbox")?.id || ""
  const currentFolder = folders.find((folder) => folder.id === activeFolder)
  const emailsKey = !demoMode && activeFolder ? ["mail-emails", mailbox.id, activeFolder, currentFolder?.kind] : null
  const { data: fetchedEmails = [], error, isLoading, mutate } = useSWR<Email[]>(emailsKey, async () => {
    let request = client.from("emails").select("id,sender_email,recipients,subject,body_text,body_html,direction,status,is_read,is_starred,created_at,thread_id").eq("mailbox_id", mailbox.id)
    request = currentFolder?.kind === "starred" ? request.eq("is_starred", true) : request.eq("folder_id", activeFolder)
    const { data, error } = await request.order("created_at", { ascending: false }).limit(100)
    if (error) throw error
    return data ?? []
  }, { fallbackData: demoMode ? demoEmails : undefined, revalidateOnFocus: !demoMode })
  const emails = demoMode ? demoEmails ?? [] : fetchedEmails
  const { data: fetchedAttachments = [] } = useSWR<Attachment[]>(!demoMode && selected ? ["mail-attachments", selected.id] : null, async () => {
    const { data, error } = await client.from("email_attachments").select("id,file_name,content_type,size_bytes").eq("email_id", selected!.id).order("created_at")
    if (error) throw error
    return data ?? []
  }, { fallbackData: demoMode ? demoAttachments : undefined, revalidateOnFocus: !demoMode })
  const attachments = demoMode ? demoAttachments ?? [] : fetchedAttachments
  const visible = useMemo(() => {
    const folderEmails = demoMode ? emails.filter((email) => {
      if (currentFolder?.kind === "starred") return email.is_starred
      if (currentFolder?.kind === "drafts") return email.status === "draft"
      if (currentFolder?.kind === "sent") return email.direction === "outgoing" && email.status !== "draft"
      if (currentFolder?.kind === "inbox") return email.direction !== "outgoing" && email.status !== "draft"
      return false
    }) : emails
    return folderEmails.filter((email) => `${email.subject} ${email.sender_email} ${email.body_text}`.toLowerCase().includes(query.toLowerCase()))
  }, [emails, query, demoMode, currentFolder?.kind])

  function openComposer(initial: Composer = {}) {
    if (demoMode) { setNotice("Presentation preview is read-only. No message was created."); return }
    setComposer(initial)
    setComposeOpen(true)
  }

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (demoMode) { setNotice("Presentation preview is read-only. No message was sent."); return }
    const form = new FormData(event.currentTarget)
    form.set("mailboxId", mailbox.id)
    if (composer.emailId) form.set("emailId", composer.emailId)
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch("/api/mail/send", { method: "POST", body: form })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Message could not be sent.")
      setComposeOpen(false)
      setComposer({})
      setNotice("Message sent.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Message could not be sent.")
    } finally { setBusy(false) }
  }

  async function saveDraft(event: MouseEvent<HTMLButtonElement>) {
    if (demoMode) { setNotice("Presentation preview is read-only. No draft was saved."); return }
    const formElement = event.currentTarget.closest("form")
    if (!formElement) return
    const form = new FormData(formElement)
    form.set("mailboxId", mailbox.id)
    if (composer.emailId) form.set("emailId", composer.emailId)
    setBusy(true)
    try {
      const response = await fetch("/api/mail/drafts", { method: "POST", body: form })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Draft could not be saved.")
      setComposer({ ...composer, emailId: result.id })
      setNotice("Draft saved.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Draft could not be saved.")
    } finally { setBusy(false) }
  }

  async function selectEmail(email: Email) {
    setSelected(email)
    if (demoMode || email.is_read) return
    await client.from("emails").update({ is_read: true }).eq("id", email.id)
    setSelected({ ...email, is_read: true })
    await mutate()
  }

  async function toggleStar(email: Email) {
    if (demoMode) { setNotice("Presentation preview is read-only. No message was changed."); return }
    const next = !email.is_starred
    await client.from("emails").update({ is_starred: next }).eq("id", email.id)
    await mutate()
    if (selected?.id === email.id) setSelected({ ...email, is_starred: next })
  }

  async function moveMessage(kind: "archive" | "spam" | "trash") {
    if (!selected) return
    if (demoMode) { setNotice("Presentation preview is read-only. No message was moved."); return }
    const folder = folders.find((item) => item.kind === kind)
    if (!folder) return
    const { error: updateError } = await client.from("emails").update({ folder_id: folder.id }).eq("id", selected.id)
    if (updateError) { setNotice("Message could not be moved."); return }
    setSelected(null)
    setNotice(`Message moved to ${kind}.`)
    await mutate()
  }

  async function signOut() {
    if (demoMode) return
    await client.auth.signOut()
    router.refresh()
  }

  const displayBody = selected?.body_text || selected?.body_html?.replace(/<[^>]*>/g, " ") || "This message has no text body."
  const folderName = currentFolder?.name || "Inbox"
  const unreadCount = emails.filter((email) => !email.is_read).length

  return (
    <MailLayout
      identity={identity}
      mailbox={mailbox}
      folders={folders}
      activeFolder={activeFolder}
      unreadCount={unreadCount}
      demoMode={demoMode}
      selected={Boolean(selected)}
      onSignOut={signOut}
      onCompose={() => openComposer()}
      onFolderChange={(id) => { setFolderId(id); setSelected(null) }}
    >
      <div className="inbox-toolbar"><div><p className="eyebrow">YOUR MAILBOX</p><h1>{folderName}</h1></div><label className="search-box"><Search aria-hidden="true" /><span className="sr-only">Search messages</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search messages" /></label></div>
      {notice && <p className="inline-notice" role="status">{notice}</p>}
      <div className={`message-columns ${selected ? "has-selected" : ""}`}>
        <MessageList emails={visible} selectedId={selected?.id ?? null} isLoading={isLoading} error={error} folderName={folderName} mailboxEmail={mailbox.email} demoMode={demoMode} onSelect={selectEmail} onToggleStar={toggleStar} />
        <MessageReader selected={selected} attachments={attachments} mailbox={mailbox} displayBody={displayBody} demoMode={demoMode} onBack={() => setSelected(null)} onMove={moveMessage} onToggleStar={toggleStar} onOpenComposer={openComposer} />
      </div>
      <MailComposer open={composeOpen} composer={composer} mailbox={mailbox} busy={busy} onClose={() => setComposeOpen(false)} onSubmit={submitMessage} onSaveDraft={saveDraft} />
    </MailLayout>
  )
}

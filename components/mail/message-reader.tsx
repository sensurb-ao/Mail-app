import { Archive, ArrowLeft, Forward, Mail, Paperclip, Reply, ShieldAlert, Star, Trash2 } from "lucide-react"
import type { Attachment, Composer, Email, Mailbox } from "./types"
import { LocalTime } from "@/components/shared/local-time"

export function MessageReader({ selected, attachments, mailbox, displayBody, demoMode, onBack, onMove, onToggleStar, onOpenComposer }: {
  selected: Email | null
  attachments: Attachment[]
  mailbox: Mailbox
  displayBody: string
  demoMode: boolean
  onBack: () => void
  onMove: (kind: "archive" | "spam" | "trash") => void
  onToggleStar: (email: Email) => void
  onOpenComposer: (initial?: Composer) => void
}) {
  return (
    <section className="message-detail" aria-label="Selected message">
      {selected ? <>
        <div className="detail-toolbar">
          <button className="text-action" onClick={onBack}><ArrowLeft aria-hidden="true" /> Back to list</button>
          <div className="detail-actions">
            <button type="button" className="icon-action" aria-label="Archive message" onClick={() => onMove("archive")} disabled={demoMode}><Archive /></button>
            <button type="button" className="icon-action" aria-label="Mark as spam" onClick={() => onMove("spam")} disabled={demoMode}><ShieldAlert /></button>
            <button type="button" className="icon-action" aria-label="Move to trash" onClick={() => onMove("trash")} disabled={demoMode}><Trash2 /></button>
            <button type="button" className={`star-button ${selected.is_starred ? "starred" : ""}`} aria-label={selected.is_starred ? "Remove star" : "Star message"} onClick={() => onToggleStar(selected)} disabled={demoMode}><Star fill={selected.is_starred ? "currentColor" : "none"} /></button>
          </div>
        </div>
        <h2>{selected.subject || "(no subject)"}</h2>
        <div className="message-meta"><strong>{selected.sender_email}</strong><span><LocalTime value={selected.created_at} /></span></div>
        <p className="message-to">To: {selected.recipients?.join(", ") || mailbox.email}</p>
        <pre className="message-body">{displayBody}</pre>
        {!!attachments.length && <div className="attachment-list"><p>Attachments</p>{attachments.map((attachment) => demoMode ? <div key={attachment.id} className="preview-attachment"><Paperclip aria-hidden="true" /><span>{attachment.file_name}</span><small>Sample · {Math.ceil(attachment.size_bytes / 1024)} KB</small></div> : <a key={attachment.id} href={`/api/mail/attachments/${attachment.id}`} target="_blank" rel="noreferrer"><Paperclip aria-hidden="true" /><span>{attachment.file_name}</span><small>{Math.ceil(attachment.size_bytes / 1024)} KB</small></a>)}</div>}
        {selected.status === "draft" ? <div className="reply-actions"><button className="secondary-action" onClick={() => onOpenComposer({ to: selected.recipients?.join(", "), subject: selected.subject, text: selected.body_text, threadId: selected.thread_id ?? undefined, emailId: selected.id })} disabled={demoMode}><Mail aria-hidden="true" /> Edit draft</button></div> : <div className="reply-actions"><button className="secondary-action" onClick={() => onOpenComposer({ to: selected.sender_email, subject: selected.subject.toLowerCase().startsWith("re:") ? selected.subject : `Re: ${selected.subject}`, threadId: selected.thread_id ?? undefined })} disabled={demoMode}><Reply aria-hidden="true" /> Reply</button><button className="secondary-action" onClick={() => onOpenComposer({ subject: `Fwd: ${selected.subject}`, text: `\n\n---------- Forwarded message ----------\nFrom: ${selected.sender_email}\nSubject: ${selected.subject}\n\n${displayBody}` })} disabled={demoMode}><Forward aria-hidden="true" /> Forward</button></div>}
      </> : <div className="detail-placeholder"><Mail aria-hidden="true" /><strong>Select a message to read</strong><p>{demoMode ? "Sample content only; it is not connected to a real mailbox." : "Message content shown in your assigned mailbox."}</p></div>}
    </section>
  )
}

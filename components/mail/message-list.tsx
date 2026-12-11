import { Inbox, Star } from "lucide-react"
import type { Email } from "./types"
import { LocalTime } from "@/components/shared/local-time"

export function MessageList({ emails, selectedId, isLoading, error, folderName, mailboxEmail, onSelect, onToggleStar }: {
  emails: Email[]
  selectedId: string | null
  isLoading: boolean
  error: Error | undefined
  folderName: string
  mailboxEmail: string
  onSelect: (email: Email) => void
  onToggleStar: (email: Email) => void
}) {
  return (
    <div className="message-list" aria-label={`${folderName} messages`}>
      {isLoading && <p className="empty-row">Loading messages…</p>}
      {error && <p className="inline-error" role="alert">Messages could not be loaded.</p>}
      {!isLoading && !error && emails.map((email) => (
        <article key={email.id} className={`message-row ${selectedId === email.id ? "selected" : ""} ${email.is_read ? "read" : "unread"}`}>
          {!email.is_read && <span className="unread-marker" aria-label="Unread" />}
          <button type="button" className="message-open-button" onClick={() => onSelect(email)} aria-label={`Open message ${email.subject || "(no subject)"}`}>
            <span className="message-sender">{email.direction === "outgoing" ? `To: ${email.recipients?.[0] || "recipient"}` : email.sender_email}</span>
            <strong>{email.subject || "(no subject)"}</strong>
            <span className="message-preview">{email.body_text?.slice(0, 100) || "No preview available"}</span>
            <LocalTime value={email.created_at} format="date" />
          </button>
          <button type="button" className={`star-button ${email.is_starred ? "starred" : ""}`} aria-label={email.is_starred ? "Remove star" : "Star message"} onClick={() => onToggleStar(email)}>
            <Star aria-hidden="true" fill={email.is_starred ? "currentColor" : "none"} />
          </button>
        </article>
      ))}
      {!isLoading && !error && !emails.length && <div className="inbox-empty"><Inbox aria-hidden="true" /><strong>No messages here</strong><p>Messages delivered to {mailboxEmail} will appear in this folder.</p></div>}
    </div>
  )
}

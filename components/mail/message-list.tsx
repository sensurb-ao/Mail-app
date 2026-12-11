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
      {isLoading && <p className="empty-row">A carregar mensagens…</p>}
      {error && <p className="inline-error" role="alert">Não foi possível carregar as mensagens.</p>}
      {!isLoading && !error && emails.map((email) => (
        <article key={email.id} className={`message-row ${selectedId === email.id ? "selected" : ""} ${email.is_read ? "read" : "unread"}`}>
          {!email.is_read && <span className="unread-marker" aria-label="Não lida" />}
          <button type="button" className="message-open-button" onClick={() => onSelect(email)} aria-label={`Abrir mensagem ${email.subject || "(sem assunto)"}`}>
            <span className="message-sender">{email.direction === "outgoing" ? `Para: ${email.recipients?.[0] || "recipient"}` : email.sender_email}</span>
            <strong>{email.subject || "(sem assunto)"}</strong>
            <span className="message-preview">{email.body_text?.slice(0, 100) || "Sem pré-visualização disponível"}</span>
            <LocalTime value={email.created_at} format="date" />
          </button>
          <button type="button" className={`star-button ${email.is_starred ? "starred" : ""}`} aria-label={email.is_starred ? "Remover estrela" : "Destacar mensagem"} onClick={() => onToggleStar(email)}>
            <Star aria-hidden="true" fill={email.is_starred ? "currentColor" : "none"} />
          </button>
        </article>
      ))}
      {!isLoading && !error && !emails.length && <div className="inbox-empty"><Inbox aria-hidden="true" /><strong>Sem mensagens aqui</strong><p>As mensagens entregues em {mailboxEmail} aparecerão nesta pasta.</p></div>}
    </div>
  )
}

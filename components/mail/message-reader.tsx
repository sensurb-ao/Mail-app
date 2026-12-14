import { Archive, ArrowLeft, Filter, Forward, Inbox, Mail, Paperclip, Reply, RotateCcw, ShieldAlert, Star, Trash2 } from "lucide-react"
import type { Attachment, Composer, Email, Mailbox } from "./types"
import { LocalTime } from "@/components/shared/local-time"
import { sanitizeMailHtml } from "@/lib/mail-html"
import { trashExpiryLabel } from "@/lib/mail-retention"

function displayName(value: string) {
  const raw = (value || "").trim()
  if (!raw) return "Remetente desconhecido"
  const named = raw.match(/^"?([^"<]+)"?\s*</)
  if (named?.[1]) return named[1].trim()
  if (raw.includes("@")) {
    const local = raw.split("@")[0]
    return local.replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
  }
  return raw
}

export function MessageReader({ selected, attachments, mailbox, displayBody, isTrashed, onBack, onMove, onTrash, onRestore, onDeleteForever, onToggleStar, onFilterByEmail, onOpenComposer }: {
  selected: Email | null
  attachments: Attachment[]
  mailbox: Mailbox
  displayBody: string
  isTrashed: boolean
  onBack: () => void
  onMove: (kind: "archive" | "spam") => void
  onTrash: (email: Email) => void
  onRestore: (email: Email) => void
  onDeleteForever: (email: Email) => void
  onToggleStar: (email: Email) => void
  onFilterByEmail: (address: string, scope: "from" | "to") => void
  onOpenComposer: (initial?: Composer) => void
}) {
  if (!selected) {
    return (
      <section className="mail-detail" aria-label="Mensagem selecionada">
        <div className="mail-detail-placeholder">
          <span className="mail-detail-placeholder-icon"><Inbox aria-hidden="true" /></span>
          <strong>Selecione uma mensagem</strong>
          <p>Escolha uma mensagem da lista para ler, responder ou reencaminhar.</p>
        </div>
      </section>
    )
  }

  const fromLabel = selected.direction === "outgoing"
    ? `Para: ${selected.recipients?.join(", ") || mailbox.email}`
    : displayName(selected.sender_email)
  const fromEmail = selected.direction === "outgoing" ? mailbox.email : selected.sender_email
  const direction = selected.status === "draft" ? "Rascunho" : selected.direction === "outgoing" ? "Enviada" : "Recebida"

  return (
    <section className="mail-detail" aria-label="Mensagem selecionada">
      <div className="mail-detail-toolbar">
        <button type="button" className="mail-back" onClick={onBack}><ArrowLeft aria-hidden="true" /> Voltar</button>
        <div className="mail-detail-actions">
          <button
            type="button"
            className="mail-action"
            aria-label="Filtrar por este e-mail"
            title="Filtrar por este e-mail"
            onClick={() => onFilterByEmail(selected.direction === "outgoing" ? (selected.recipients?.[0] ?? mailbox.email) : selected.sender_email, selected.direction === "outgoing" ? "to" : "from")}
          >
            <Filter aria-hidden="true" />
          </button>
          {isTrashed ? (
            <>
              <button type="button" className="mail-action" aria-label="Restaurar mensagem" title="Restaurar" onClick={() => onRestore(selected)}><RotateCcw aria-hidden="true" /></button>
              <button type="button" className="mail-action danger" aria-label="Eliminar definitivamente" title="Eliminar definitivamente" onClick={() => onDeleteForever(selected)}><Trash2 aria-hidden="true" /></button>
            </>
          ) : (
            <>
              <button type="button" className="mail-action" aria-label="Arquivar mensagem" title="Arquivar" onClick={() => onMove("archive")}><Archive aria-hidden="true" /></button>
              <button type="button" className="mail-action" aria-label="Marcar como spam" title="Marcar como spam" onClick={() => onMove("spam")}><ShieldAlert aria-hidden="true" /></button>
              <button type="button" className="mail-action danger" aria-label="Mover para o lixo" title="Mover para o lixo" onClick={() => onTrash(selected)}><Trash2 aria-hidden="true" /></button>
            </>
          )}
          <button type="button" className={`mail-action ${selected.is_starred ? "starred" : ""}`} aria-label={selected.is_starred ? "Remover estrela" : "Destacar mensagem"} title={selected.is_starred ? "Remover estrela" : "Destacar"} onClick={() => onToggleStar(selected)}><Star aria-hidden="true" fill={selected.is_starred ? "currentColor" : "none"} /></button>
        </div>
      </div>

      {isTrashed && (
        <p className="mail-trash-note">
          <Trash2 aria-hidden="true" />
          {trashExpiryLabel(selected.deleted_at)
            ? `No lixo — ${trashExpiryLabel(selected.deleted_at)}. Depois de 30 dias é eliminada automaticamente.`
            : "No lixo — é eliminada automaticamente após 30 dias."}
        </p>
      )}

      <div className="mail-detail-title">
        <h2>{selected.subject || "(sem assunto)"}</h2>
        <span className={`mail-direction ${selected.status === "draft" ? "draft" : selected.direction}`}>{direction}</span>
      </div>

      <div className="mail-detail-head">
        <span className="mail-avatar" aria-hidden="true">{fromLabel.replace(/^Para:\s*/, "").slice(0, 1).toUpperCase()}</span>
        <div className="mail-detail-from">
          <strong>{fromLabel}</strong>
          <span>{fromEmail}</span>
        </div>
        <div className="mail-detail-date">
          <LocalTime value={selected.created_at} format="date" />
          <LocalTime value={selected.created_at} format="time" />
        </div>
      </div>
      <p className="mail-to-line">Para: {selected.recipients?.join(", ") || mailbox.email}</p>

      {selected.body_html?.trim() ? (
        <div className="mail-body mail-body-html" dangerouslySetInnerHTML={{ __html: sanitizeMailHtml(selected.body_html) }} />
      ) : (
        <pre className="mail-body">{displayBody}</pre>
      )}

      {!!attachments.length && (
        <div className="mail-attachments">
          <p>Anexos <span>{attachments.length}</span></p>
          <div className="mail-attachment-grid">
            {attachments.map((attachment) => (
              <a key={attachment.id} href={`/api/mail/attachments/${attachment.id}`} target="_blank" rel="noreferrer">
                <span className="mail-attachment-icon"><Paperclip aria-hidden="true" /></span>
                <span className="mail-attachment-name">{attachment.file_name}</span>
                <small>{Math.ceil(attachment.size_bytes / 1024)} KB</small>
              </a>
            ))}
          </div>
        </div>
      )}

      {selected.status === "draft" ? (
        <div className="mail-reply-actions">
          <button type="button" className="btn btn-primary" onClick={() => onOpenComposer({ to: selected.recipients?.join(", "), subject: selected.subject, text: selected.body_html || selected.body_text, threadId: selected.thread_id ?? undefined, emailId: selected.id })}><Mail aria-hidden="true" /> Editar rascunho</button>
        </div>
      ) : (
        <div className="mail-reply-actions">
          <button type="button" className="btn btn-primary" onClick={() => onOpenComposer({ to: selected.direction === "outgoing" ? selected.recipients?.join(", ") : selected.sender_email, subject: selected.subject.toLowerCase().startsWith("re:") ? selected.subject : `Re: ${selected.subject}`, threadId: selected.thread_id ?? undefined })}><Reply aria-hidden="true" /> Responder</button>
          <button type="button" className="btn btn-secondary" onClick={() => onOpenComposer({ subject: `Fwd: ${selected.subject}`, text: `

---------- Mensagem reencaminhada ----------
De: ${selected.sender_email}
Assunto: ${selected.subject}

${displayBody}` })}><Forward aria-hidden="true" /> Reencaminhar</button>
        </div>
      )}
    </section>
  )
}

import { Archive, ArrowLeft, Forward, Inbox, Mail, Paperclip, Reply, ShieldAlert, Star, Trash2 } from "lucide-react"
import type { Attachment, Composer, Email, Mailbox } from "./types"
import { LocalTime } from "@/components/shared/local-time"

export function MessageReader({ selected, attachments, mailbox, displayBody, onBack, onMove, onToggleStar, onOpenComposer }: {
  selected: Email | null
  attachments: Attachment[]
  mailbox: Mailbox
  displayBody: string
  onBack: () => void
  onMove: (kind: "archive" | "spam" | "trash") => void
  onToggleStar: (email: Email) => void
  onOpenComposer: (initial?: Composer) => void
}) {
  return (
    <section className="message-detail" aria-label="Mensagem seleccionada">
      {selected ? <>
        <div className="detail-toolbar">
          <button type="button" className="link-action" onClick={onBack}><ArrowLeft aria-hidden="true" /> Voltar à lista</button>
          <div className="detail-actions">
            <button type="button" className="icon-action" aria-label="Arquivar mensagem" title="Arquivar" onClick={() => onMove("archive")}><Archive /></button>
            <button type="button" className="icon-action" aria-label="Marcar como spam" title="Marcar como spam" onClick={() => onMove("spam")}><ShieldAlert /></button>
            <button type="button" className="icon-action" aria-label="Mover para o lixo" title="Mover para o lixo" onClick={() => onMove("trash")}><Trash2 /></button>
            <button type="button" className={`star-button ${selected.is_starred ? "starred" : ""}`} aria-label={selected.is_starred ? "Remover estrela" : "Destacar mensagem"} onClick={() => onToggleStar(selected)}><Star fill={selected.is_starred ? "currentColor" : "none"} /></button>
          </div>
        </div>
        <h2>{selected.subject || "(sem assunto)"}</h2>
        <div className="message-meta"><strong>{selected.sender_email}</strong><LocalTime value={selected.created_at} /></div>
        <p className="message-to">Para: {selected.recipients?.join(", ") || mailbox.email}</p>
        <pre className="message-body">{displayBody}</pre>
        {!!attachments.length && <div className="attachment-list"><p>Anexos</p>{attachments.map((attachment) => (
          <a key={attachment.id} href={`/api/mail/attachments/${attachment.id}`} target="_blank" rel="noreferrer"><Paperclip aria-hidden="true" /><span>{attachment.file_name}</span><small>{Math.ceil(attachment.size_bytes / 1024)} KB</small></a>
        ))}</div>}
        {selected.status === "draft" ? (
          <div className="reply-actions"><button type="button" className="btn btn-secondary" onClick={() => onOpenComposer({ to: selected.recipients?.join(", "), subject: selected.subject, text: selected.body_text, threadId: selected.thread_id ?? undefined, emailId: selected.id })}><Mail aria-hidden="true" /> Editar rascunho</button></div>
        ) : (
          <div className="reply-actions">
            <button type="button" className="btn btn-secondary" onClick={() => onOpenComposer({ to: selected.sender_email, subject: selected.subject.toLowerCase().startsWith("re:") ? selected.subject : `Re: ${selected.subject}`, threadId: selected.thread_id ?? undefined })}><Reply aria-hidden="true" /> Responder</button>
            <button type="button" className="btn btn-secondary" onClick={() => onOpenComposer({ subject: `Fwd: ${selected.subject}`, text: `

---------- Mensagem reencaminhada ----------
De: ${selected.sender_email}
Assunto: ${selected.subject}

${displayBody}` })}><Forward aria-hidden="true" /> Reencaminhar</button>
          </div>
        )}
      </> : <div className="detail-placeholder"><Inbox aria-hidden="true" /><strong>Seleccione uma mensagem para ler</strong><p>Escolha uma mensagem da lista para ver o conteúdo aqui.</p></div>}
    </section>
  )
}

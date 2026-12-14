import { Inbox, RotateCcw, Star, Trash2 } from "lucide-react"
import type { Email } from "./types"
import { LocalTime } from "@/components/shared/local-time"
import { trashExpiryLabel } from "@/lib/mail-retention"

function senderLabel(email: Email) {
  if (email.direction === "outgoing") {
    const recipient = email.recipients?.[0]
    return recipient ? `Para: ${recipient}` : "Enviado"
  }
  const raw = (email.sender_email || "").trim()
  if (!raw) return "Remetente desconhecido"
  const named = raw.match(/^"?([^"<]+)"?\s*</)
  if (named?.[1]) return named[1].trim()
  if (raw.includes("@")) {
    const local = raw.split("@")[0]
    return local.replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
  }
  return raw
}

function preview(email: Email) {
  const text = email.body_text || email.body_html?.replace(/<[^>]*>/g, " ") || ""
  return text.replace(/\s+/g, " ").trim().slice(0, 160)
}

export function MessageList({ emails, selectedId, isLoading, error, folderName, folderKind, mailboxEmail, hasFilters, onSelect, onToggleStar, onTrash, onRestore, onDeleteForever, onClearFilters, onCompose }: {
  emails: Email[]
  selectedId: string | null
  isLoading: boolean
  error: Error | undefined
  folderName: string
  folderKind: string
  mailboxEmail: string
  hasFilters: boolean
  onSelect: (email: Email) => void
  onToggleStar: (email: Email) => void
  onTrash: (email: Email) => void
  onRestore: (email: Email) => void
  onDeleteForever: (email: Email) => void
  onClearFilters: () => void
  onCompose?: () => void
}) {
  const isTrash = folderKind === "trash"
  return (
    <div className="mail-list" aria-label={`Mensagens de ${folderName}`}>
      {isLoading && (
        <div className="mail-skeleton" aria-label="A carregar mensagens">
          {Array.from({ length: 6 }, (_, index) => <div key={index} className="mail-skeleton-row" />)}
        </div>
      )}
      {error && <p className="inline-error" role="alert">Não foi possível carregar as mensagens.</p>}
      {!isLoading && !error && emails.map((email) => {
        const label = senderLabel(email)
        const snippet = preview(email)
        const expiry = isTrash ? trashExpiryLabel(email.deleted_at) : null
        return (
          <article key={email.id} className={`mail-row ${selectedId === email.id ? "selected" : ""} ${email.is_read ? "read" : "unread"}`}>
            <button type="button" className="mail-row-button" onClick={() => onSelect(email)} aria-label={`Abrir mensagem ${email.subject || "(sem assunto)"}`}>
              <span className="mail-avatar" aria-hidden="true">{label.replace(/^Para:\s*/, "").slice(0, 1).toUpperCase()}</span>
              <span className="mail-row-body">
                <span className="mail-row-top">
                  <span className="mail-sender" title={email.sender_email}>{label}</span>
                  {expiry && <span className="mail-expiry">{expiry}</span>}
                  <LocalTime value={email.created_at} format="mail" />
                </span>
                <span className="mail-row-subject">
                  {email.subject || "(sem assunto)"}
                  {email.status === "draft" && <span className="mail-badge">Rascunho</span>}
                </span>
                <span className="mail-row-snippet">{snippet || "Sem pré-visualização disponível"}</span>
              </span>
            </button>
            <span className="mail-row-actions">
              <button type="button" className={`mail-row-action ${email.is_starred ? "starred" : ""}`} aria-label={email.is_starred ? "Remover estrela" : "Destacar mensagem"} title={email.is_starred ? "Remover estrela" : "Destacar"} onClick={() => onToggleStar(email)}>
                <Star aria-hidden="true" fill={email.is_starred ? "currentColor" : "none"} />
              </button>
              {isTrash ? (
                <>
                  <button type="button" className="mail-row-action" aria-label="Restaurar mensagem" title="Restaurar" onClick={() => onRestore(email)}>
                    <RotateCcw aria-hidden="true" />
                  </button>
                  <button type="button" className="mail-row-action danger" aria-label="Eliminar definitivamente" title="Eliminar definitivamente" onClick={() => onDeleteForever(email)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </>
              ) : (
                <button type="button" className="mail-row-action danger" aria-label="Mover para o lixo" title="Mover para o lixo" onClick={() => onTrash(email)}>
                  <Trash2 aria-hidden="true" />
                </button>
              )}
            </span>
          </article>
        )
      })}
      {!isLoading && !error && !emails.length && (
        <div className="mail-empty">
          <span className="mail-empty-icon"><Inbox aria-hidden="true" /></span>
          <strong>{hasFilters ? "Nenhuma mensagem corresponde aos filtros" : `Sem mensagens em ${folderName}`}</strong>
          <p>{hasFilters ? "Ajuste o e-mail ou a pesquisa para ver mais resultados." : `As mensagens de ${mailboxEmail} aparecem nesta pasta quando chegarem ou forem enviadas.`}</p>
          {hasFilters ? (
            <button type="button" className="btn btn-secondary" onClick={onClearFilters}>Limpar filtros</button>
          ) : (
            onCompose && <button type="button" className="btn btn-primary" onClick={onCompose}>Escrever mensagem</button>
          )}
        </div>
      )}
    </div>
  )
}

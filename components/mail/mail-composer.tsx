"use client"

import { useEffect, useRef, useState } from "react"
import type { FormEvent, MouseEvent } from "react"
import { FileText, Minus, Paperclip, Send, Trash2, X } from "lucide-react"
import type { Composer, Mailbox } from "./types"

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function MailComposer({ open, composer, mailbox, busy, onClose, onSubmit, onSaveDraft }: {
  open: boolean
  composer: Composer
  mailbox: Mailbox
  busy: boolean
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onSaveDraft: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  const [minimized, setMinimized] = useState(false)
  const [showCc, setShowCc] = useState(false)
  const [showBcc, setShowBcc] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) setMinimized(false)
  }, [open, composer.emailId, composer.threadId, composer.to])

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open, onClose])

  if (!open) return null

  function removeFile(index: number) {
    const next = files.filter((_, item) => item !== index)
    setFiles(next)
    if (fileRef.current) {
      const transfer = new DataTransfer()
      next.forEach((file) => transfer.items.add(file))
      fileRef.current.files = transfer.files
    }
  }

  const formKey = `${composer.emailId ?? "new"}-${composer.threadId ?? "root"}-${composer.to ?? ""}`

  return (
    <div className="compose-dock" role="dialog" aria-label={composer.emailId ? "Editar rascunho" : "Nova mensagem"}>
      <section className={`compose-shell ${minimized ? "minimized" : ""}`}>
        <header className="compose-head">
          <strong>{composer.emailId ? "Editar rascunho" : "Nova mensagem"}</strong>
          <div className="compose-head-actions">
            <button type="button" onClick={() => setMinimized((value) => !value)} aria-label={minimized ? "Expandir mensagem" : "Minimizar mensagem"} title={minimized ? "Expandir" : "Minimizar"}>
              <Minus aria-hidden="true" />
            </button>
            <button type="button" onClick={onClose} aria-label="Fechar mensagem" title="Fechar">
              <X aria-hidden="true" />
            </button>
          </div>
        </header>

        <form key={formKey} className="compose-form" onSubmit={onSubmit}>
          <p className="compose-from">De: <strong>{mailbox.display_name} &lt;{mailbox.email}&gt;</strong></p>

          <div className="compose-field">
            <label htmlFor="compose-to">Para</label>
            <input id="compose-to" name="to" type="text" defaultValue={composer.to} placeholder="nome@exemplo.com" autoComplete="off" required autoFocus />
            <button type="button" className={`compose-cc-toggle ${showCc ? "active" : ""}`} onClick={() => setShowCc((value) => !value)}>Cc</button>
            <button type="button" className={`compose-cc-toggle ${showBcc ? "active" : ""}`} onClick={() => setShowBcc((value) => !value)}>Bcc</button>
          </div>

          {showCc && (
            <div className="compose-field">
              <label htmlFor="compose-cc">Cc</label>
              <input id="compose-cc" name="cc" type="text" placeholder="Opcional, separado por vírgulas" autoComplete="off" />
            </div>
          )}

          {showBcc && (
            <div className="compose-field">
              <label htmlFor="compose-bcc">Bcc</label>
              <input id="compose-bcc" name="bcc" type="text" placeholder="Opcional, separado por vírgulas" autoComplete="off" />
            </div>
          )}

          <div className="compose-field">
            <label htmlFor="compose-subject">Assunto</label>
            <input id="compose-subject" name="subject" type="text" maxLength={250} defaultValue={composer.subject} placeholder="Assunto" required />
          </div>

          <textarea className="compose-text" name="text" defaultValue={composer.text} placeholder="Escreva a sua mensagem…" required aria-label="Mensagem" />

          {composer.threadId && <input type="hidden" name="threadId" value={composer.threadId} />}

          {!!files.length && (
            <div className="compose-attachments" aria-label="Anexos selecionados">
              {files.map((file, index) => (
                <span key={`${file.name}-${file.size}-${index}`} className="compose-chip">
                  <Paperclip aria-hidden="true" />
                  <span title={file.name}>{file.name}</span>
                  <small>{fileSize(file.size)}</small>
                  <button type="button" onClick={() => removeFile(index)} aria-label={`Remover ${file.name}`}><X aria-hidden="true" /></button>
                </span>
              ))}
            </div>
          )}

          <input ref={fileRef} type="file" name="attachments" multiple hidden onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />

          <footer className="compose-foot">
            <button type="submit" className="compose-send" disabled={busy}>
              {busy ? "A enviar…" : "Enviar"}
              <Send aria-hidden="true" />
            </button>
            <button type="button" className="compose-tool" title="Anexar ficheiro" aria-label="Anexar ficheiro" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Paperclip aria-hidden="true" />
            </button>
            <button type="button" className="compose-draft" onClick={onSaveDraft} disabled={busy}>
              <FileText aria-hidden="true" /> Guardar
            </button>
            <span className="spacer" />
            <span className="compose-hint">Até 8 ficheiros · 25 MB</span>
            <button type="button" className="compose-tool danger" title="Descartar mensagem" aria-label="Descartar mensagem" onClick={onClose}>
              <Trash2 aria-hidden="true" />
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

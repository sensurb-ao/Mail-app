import type { FormEvent, MouseEvent } from "react"
import type { Composer, Mailbox } from "./types"

export function MailComposer({ open, composer, mailbox, busy, onClose, onSubmit, onSaveDraft }: {
  open: boolean
  composer: Composer
  mailbox: Mailbox
  busy: boolean
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onSaveDraft: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  if (!open) return null

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="compose-modal" role="dialog" aria-modal="true" aria-labelledby="compose-title">
        <div className="modal-head"><div><p className="eyebrow">NOVA MENSAGEM</p><h2 id="compose-title">{composer.emailId ? "Editar rascunho" : "Escrever"}</h2></div><button type="button" className="quiet-button" aria-label="Fechar editor" onClick={onClose}>Fechar</button></div>
        <form className="form-stack" onSubmit={onSubmit}>
          <label className="field">De<input value={`${mailbox.display_name} <${mailbox.email}>`} readOnly /></label>
          <label className="field">Para<input name="to" type="text" defaultValue={composer.to} placeholder="nome@exemplo.com, colega@exemplo.com" required /></label>
          <label className="field">CC<input name="cc" type="text" placeholder="Opcional, separados por vírgulas" /></label>
          <label className="field">BCC<input name="bcc" type="text" placeholder="Opcional, separados por vírgulas" /></label>
          <label className="field">Assunto<input name="subject" maxLength={250} defaultValue={composer.subject} required /></label>
          <label className="field">Mensagem<textarea name="text" rows={8} defaultValue={composer.text} required /></label>
          {composer.threadId && <input type="hidden" name="threadId" value={composer.threadId} />}
          <label className="field">Anexos<input name="attachments" type="file" multiple /><span className="field-help">Até 8 ficheiros; 10 MB cada.</span></label>
          <div className="modal-actions"><span className="muted">Enviado como {mailbox.email}</span><div><button type="button" className="btn btn-secondary" disabled={busy} onClick={onSaveDraft}>Guardar rascunho</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "A enviar…" : "Enviar mensagem"}</button></div></div>
        </form>
      </section>
    </div>
  )
}

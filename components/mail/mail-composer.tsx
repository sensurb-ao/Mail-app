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
        <div className="modal-head"><div><p className="eyebrow">NEW MESSAGE</p><h2 id="compose-title">{composer.emailId ? "Edit draft" : "Compose"}</h2></div><button type="button" className="quiet-button" aria-label="Close composer" onClick={onClose}>Close</button></div>
        <form className="form-stack" onSubmit={onSubmit}>
          <label className="field">From<input value={`${mailbox.display_name} <${mailbox.email}>`} readOnly /></label>
          <label className="field">To<input name="to" type="text" defaultValue={composer.to} placeholder="name@example.com, colleague@example.com" required /></label>
          <label className="field">CC<input name="cc" type="text" placeholder="Optional, comma-separated" /></label>
          <label className="field">BCC<input name="bcc" type="text" placeholder="Optional, comma-separated" /></label>
          <label className="field">Subject<input name="subject" maxLength={250} defaultValue={composer.subject} required /></label>
          <label className="field">Message<textarea name="text" rows={8} defaultValue={composer.text} required /></label>
          {composer.threadId && <input type="hidden" name="threadId" value={composer.threadId} />}
          <label className="field">Attachments<input name="attachments" type="file" multiple /><span className="field-help">Up to 8 files; 10 MB each.</span></label>
          <div className="modal-actions"><span className="muted">Sent as {mailbox.email}</span><div><button type="button" className="btn btn-secondary" disabled={busy} onClick={onSaveDraft}>Save draft</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Sending…" : "Send message"}</button></div></div>
        </form>
      </section>
    </div>
  )
}

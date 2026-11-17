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
        <div className="compose-heading"><div><p className="eyebrow">NEW MESSAGE</p><h2 id="compose-title">{composer.emailId ? "Edit draft" : "Compose"}</h2></div><button className="quiet-button" aria-label="Close composer" onClick={onClose}>Close</button></div>
        <form className="compose-form" onSubmit={onSubmit}>
          <label>From<input value={`${mailbox.display_name} <${mailbox.email}>`} readOnly /></label>
          <label>To<input name="to" type="text" defaultValue={composer.to} placeholder="name@example.com, colleague@example.com" required /></label>
          <label>CC<input name="cc" type="text" placeholder="Optional, comma-separated" /></label>
          <label>BCC<input name="bcc" type="text" placeholder="Optional, comma-separated" /></label>
          <label>Subject<input name="subject" maxLength={250} defaultValue={composer.subject} required /></label>
          <label>Message<textarea name="text" rows={8} defaultValue={composer.text} required /></label>
          {composer.threadId && <input type="hidden" name="threadId" value={composer.threadId} />}
          <label className="attachment-field">Attachments<input name="attachments" type="file" multiple /><span>Up to 8 files; 10 MB each.</span></label>
          <div className="compose-actions"><span>Sent as {mailbox.email}</span><div><button type="button" className="secondary-action" disabled={busy} onClick={onSaveDraft}>Save draft</button><button className="primary-action" disabled={busy}>{busy ? "Sending…" : "Send message"}</button></div></div>
        </form>
      </section>
    </div>
  )
}

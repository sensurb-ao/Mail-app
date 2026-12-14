"use client"

import { useEffect, useRef, useState } from "react"
import type { FormEvent, MouseEvent } from "react"
import {
  Bold, Italic, Underline, List, ListOrdered, Link2, RemoveFormatting,
  FileText, Maximize2, Minimize2, Minus, Paperclip, Send, Trash2, Unlink, X,
} from "lucide-react"
import type { Composer, Mailbox } from "./types"
import { sanitizeMailHtml } from "@/lib/mail-html"

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function plainFromHtml(html: string) {
  const node = document.createElement("div")
  node.innerHTML = html
  return (node.innerText || node.textContent || "").replace(/\u00a0/g, " ").trim()
}

function initialHtml(text?: string) {
  if (!text) return ""
  if (/<[a-z][\s\S]*>/i.test(text)) return sanitizeMailHtml(text)
  return text
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>")}</p>`)
    .join("")
}

/** Signature images are cards/banners: force each one onto its own line in outgoing mail too. */
function normalizeSignatureHtml(html: string) {
  return html.replace(/<img\b([^>]*?)\/?>/gi, (_match, attrs: string) => {
    const src = attrs.match(/\bsrc\s*=\s*(['"])(.*?)\1/i)?.[2]
    if (!src) return ""
    const widthAttr = attrs.match(/\bwidth\s*=\s*(['"])(\d+)\1/i)?.[2]
    const width = widthAttr ? Math.min(640, Math.max(48, Number(widthAttr))) : 120
    const safeSrc = src.replace(/"/g, "&quot;")
    return `<img src="${safeSrc}" alt="" data-signature="1" width="${width}" style="width:${width}px;max-width:100%;height:auto;border:0;display:block;margin:0 0 8px;" />`
  })
}

function withSignature(body: string, signatureHtml?: string | null) {
  const signature = normalizeSignatureHtml((signatureHtml || "").trim())
  if (!signature) return body
  if (!body.trim()) {
    return `<div><br></div><div class="mail-signature-block"><br>--<br>${signature}</div>`
  }
  if (body.includes("mail-signature-block")) return body
  return `${body}<div class="mail-signature-block"><br>--<br>${signature}</div>`
}

function normalizeUrl(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed
  if (/^[\w.-]+@[\w.-]+\.\w+$/.test(trimmed)) return `mailto:${trimmed}`
  return `https://${trimmed}`
}

function findAnchor(editor: HTMLElement | null): HTMLAnchorElement | null {
  const selection = window.getSelection()
  if (!editor || !selection?.rangeCount) return null
  let node: Node | null = selection.anchorNode
  while (node && node !== editor) {
    if (node.nodeName === "A") return node as HTMLAnchorElement
    node = node.parentNode
  }
  return null
}

type FormatCommand = "bold" | "italic" | "underline" | "insertUnorderedList" | "insertOrderedList" | "removeFormat"

type LinkDraft = {
  url: string
  text: string
  existing: boolean
  range: Range | null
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
  const [expanded, setExpanded] = useState(false)
  const [showCc, setShowCc] = useState(false)
  const [showBcc, setShowBcc] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [empty, setEmpty] = useState(!composer.text)
  const [linkDraft, setLinkDraft] = useState<LinkDraft | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const editorRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLInputElement>(null)
  const htmlRef = useRef<HTMLInputElement>(null)
  const linkUrlRef = useRef<HTMLInputElement>(null)
  const savedRangeRef = useRef<Range | null>(null)
  const formKey = `${composer.emailId ?? "new"}-${composer.threadId ?? "root"}-${composer.to ?? ""}-${composer.subject ?? ""}`

  function syncHiddenFields() {
    const editor = editorRef.current
    if (!editor || !textRef.current || !htmlRef.current) return
    const html = editor.innerHTML
    const plain = plainFromHtml(html)
    htmlRef.current.value = plain ? html : ""
    textRef.current.value = plain
    setEmpty(!plain)
  }

  function restoreSelection() {
    const range = savedRangeRef.current
    const selection = window.getSelection()
    if (!range || !selection) return
    selection.removeAllRanges()
    selection.addRange(range)
  }

  function runFormat(command: FormatCommand) {
    editorRef.current?.focus()
    document.execCommand(command)
    syncHiddenFields()
  }

  function openLinkPopover() {
    const editor = editorRef.current
    editor?.focus()
    const selection = window.getSelection()
    const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null
    savedRangeRef.current = range
    const anchor = findAnchor(editor)
    const selectedText = selection?.toString() || anchor?.textContent || ""
    setLinkDraft({
      url: anchor?.getAttribute("href") || "https://",
      text: selectedText || "",
      existing: Boolean(anchor),
      range,
    })
    requestAnimationFrame(() => {
      linkUrlRef.current?.focus()
      linkUrlRef.current?.select()
    })
  }

  function applyLink() {
    if (!linkDraft) return
    const url = normalizeUrl(linkDraft.url)
    if (!url) {
      linkUrlRef.current?.focus()
      return
    }
    const editor = editorRef.current
    editor?.focus()
    restoreSelection()

    const selection = window.getSelection()
    const selected = selection?.toString() || ""
    const label = (linkDraft.text || selected || url).trim() || url
    const anchor = findAnchor(editor)

    if (anchor) {
      anchor.setAttribute("href", url)
      if (linkDraft.text.trim() && anchor.textContent !== linkDraft.text.trim()) anchor.textContent = linkDraft.text.trim()
    } else if (selected) {
      document.execCommand("createLink", false, url)
      const created = findAnchor(editor)
      if (created && linkDraft.text.trim() && created.textContent !== linkDraft.text.trim()) created.textContent = linkDraft.text.trim()
    } else {
      document.execCommand("insertHTML", false, `<a href="${url.replace(/"/g, "&quot;")}">${label.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</a>&nbsp;`)
    }

    setLinkDraft(null)
    savedRangeRef.current = null
    syncHiddenFields()
  }

  function removeLink() {
    editorRef.current?.focus()
    restoreSelection()
    const anchor = findAnchor(editorRef.current)
    if (anchor) {
      const text = document.createTextNode(anchor.textContent || "")
      anchor.replaceWith(text)
    } else {
      document.execCommand("unlink")
    }
    setLinkDraft(null)
    savedRangeRef.current = null
    syncHiddenFields()
  }

  useEffect(() => {
    if (!open) return
    setMinimized(false)
    setExpanded(false)
    setShowCc(false)
    setShowBcc(false)
    setFiles([])
    setLinkDraft(null)
    if (fileRef.current) fileRef.current.value = ""
    const seed = composer.emailId || composer.text
      ? initialHtml(composer.text)
      : withSignature("", mailbox.signature_html)
    if (editorRef.current) {
      editorRef.current.innerHTML = seed || ""
      setEmpty(!plainFromHtml(seed))
    }
    if (textRef.current) textRef.current.value = plainFromHtml(seed)
    if (htmlRef.current) htmlRef.current.value = plainFromHtml(seed) ? seed : ""
  }, [open, formKey, composer.text, composer.emailId, mailbox.signature_html])

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault()
        if (linkDraft) {
          setLinkDraft(null)
          return
        }
        if (expanded) setExpanded(false)
        else onClose()
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        openLinkPopover()
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        event.preventDefault()
        runFormat("bold")
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "i") {
        event.preventDefault()
        runFormat("italic")
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "u") {
        event.preventDefault()
        runFormat("underline")
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open, expanded, onClose, linkDraft])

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

  function prepareSubmit(event: FormEvent<HTMLFormElement>) {
    syncHiddenFields()
    if (empty) {
      event.preventDefault()
      editorRef.current?.focus()
      return
    }
    onSubmit(event)
  }

  function prepareDraft(event: MouseEvent<HTMLButtonElement>) {
    syncHiddenFields()
    onSaveDraft(event)
  }

  const shellClass = [
    "compose-shell",
    minimized ? "minimized" : "",
    expanded ? "expanded" : "",
  ].filter(Boolean).join(" ")

  return (
    <div className={`compose-dock ${expanded ? "expanded" : ""}`} role="dialog" aria-modal="true" aria-label={composer.emailId ? "Editar rascunho" : "Nova mensagem"}>
      {expanded && <button type="button" className="compose-backdrop" aria-label="Reduzir compositor" onClick={() => setExpanded(false)} />}
      <section className={shellClass}>
        <header className="compose-head">
          <strong>{composer.emailId ? "Editar rascunho" : "Nova mensagem"}</strong>
          <div className="compose-head-actions">
            <button
              type="button"
              onClick={() => { setMinimized((value) => !value); if (!minimized) setExpanded(false) }}
              aria-label={minimized ? "Restaurar mensagem" : "Minimizar mensagem"}
              title={minimized ? "Restaurar" : "Minimizar"}
            >
              <Minus aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => { setExpanded((value) => !value); setMinimized(false) }}
              aria-label={expanded ? "Reduzir compositor" : "Expandir compositor"}
              title={expanded ? "Reduzir" : "Expandir"}
            >
              {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            </button>
            <button type="button" onClick={onClose} aria-label="Fechar mensagem" title="Fechar">
              <X aria-hidden="true" />
            </button>
          </div>
        </header>

        <form key={formKey} className="compose-form" onSubmit={prepareSubmit}>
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

          <div className="compose-editor-wrap">
            <div
              ref={editorRef}
              className={`compose-editor ${empty ? "is-empty" : ""}`}
              contentEditable
              role="textbox"
              aria-multiline="true"
              aria-label="Mensagem"
              data-placeholder="Escreva a sua mensagem…"
              suppressContentEditableWarning
              onInput={syncHiddenFields}
              onBlur={syncHiddenFields}
            />
            <input ref={textRef} type="hidden" name="text" defaultValue={composer.text ?? ""} />
            <input ref={htmlRef} type="hidden" name="html" defaultValue="" />
          </div>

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
            <button type="submit" className="compose-send" disabled={busy || empty}>
              {busy ? "A enviar…" : "Enviar"}
              <Send aria-hidden="true" />
            </button>

            <div className="compose-format" role="toolbar" aria-label="Formatação de texto">
              <button type="button" className="compose-tool" title="Negrito" aria-label="Negrito" onClick={() => runFormat("bold")}><Bold aria-hidden="true" /></button>
              <button type="button" className="compose-tool" title="Itálico" aria-label="Itálico" onClick={() => runFormat("italic")}><Italic aria-hidden="true" /></button>
              <button type="button" className="compose-tool" title="Sublinhado" aria-label="Sublinhado" onClick={() => runFormat("underline")}><Underline aria-hidden="true" /></button>
              <span className="compose-format-sep" aria-hidden="true" />
              <button type="button" className="compose-tool" title="Lista" aria-label="Lista com marcadores" onClick={() => runFormat("insertUnorderedList")}><List aria-hidden="true" /></button>
              <button type="button" className="compose-tool" title="Lista numerada" aria-label="Lista numerada" onClick={() => runFormat("insertOrderedList")}><ListOrdered aria-hidden="true" /></button>
              <button type="button" className={`compose-tool ${linkDraft ? "active" : ""}`} title="Inserir ligação (Ctrl+K)" aria-label="Inserir ligação" onClick={openLinkPopover}><Link2 aria-hidden="true" /></button>
              <button type="button" className="compose-tool" title="Limpar formatação" aria-label="Limpar formatação" onClick={() => runFormat("removeFormat")}><RemoveFormatting aria-hidden="true" /></button>

              {linkDraft && (
                <div className="compose-link-popover" role="dialog" aria-label="Editar ligação">
                  <label>
                    Texto
                    <input
                      value={linkDraft.text}
                      onChange={(event) => setLinkDraft({ ...linkDraft, text: event.target.value })}
                      placeholder="Texto visível"
                      autoComplete="off"
                    />
                  </label>
                  <label>
                    Endereço
                    <input
                      ref={linkUrlRef}
                      value={linkDraft.url}
                      onChange={(event) => setLinkDraft({ ...linkDraft, url: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault()
                          applyLink()
                        }
                      }}
                      placeholder="https://exemplo.com"
                      autoComplete="off"
                      inputMode="url"
                    />
                  </label>
                  <div className="compose-link-actions">
                    {linkDraft.existing && (
                      <button type="button" className="btn btn-secondary" onClick={removeLink}>
                        <Unlink aria-hidden="true" /> Remover
                      </button>
                    )}
                    <button type="button" className="btn btn-secondary" onClick={() => setLinkDraft(null)}>Cancelar</button>
                    <button type="button" className="btn btn-primary" onClick={applyLink}>Aplicar</button>
                  </div>
                </div>
              )}
            </div>

            <button type="button" className="compose-tool" title="Anexar ficheiro" aria-label="Anexar ficheiro" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Paperclip aria-hidden="true" />
            </button>
            <button type="button" className="compose-draft" onClick={prepareDraft} disabled={busy}>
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

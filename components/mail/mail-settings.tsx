"use client"

import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react"
import {
  Bold, Camera, ImagePlus, Italic, Link2, Trash2, Underline, X,
} from "lucide-react"
import type { MailSettings } from "./types"

const DRAWER_MIN = 420
const DRAWER_MAX = 760
const DRAWER_DEFAULT = 520
const IMAGE_SIZES = [
  { id: "sm", label: "Pequeno", width: 72 },
  { id: "md", label: "Médio", width: 120 },
  { id: "lg", label: "Grande", width: 180 },
  { id: "xl", label: "Cartão", width: 520 },
] as const

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?"
}

/** Signature images are banners/cards: force them onto their own line (text below, never beside). */
function normalizeSignatureImages(root: HTMLElement | null) {
  root?.querySelectorAll("img").forEach((image) => {
    image.style.display = "block"
    image.style.margin = "0 0 8px"
    image.style.maxWidth = "100%"
    image.style.height = "auto"
    image.style.verticalAlign = ""
  })
}

function normalizeUrl(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

function readStoredWidth() {
  if (typeof window === "undefined") return DRAWER_DEFAULT
  const value = Number(window.localStorage.getItem("mail-settings-drawer-width") || "")
  if (!Number.isFinite(value)) return DRAWER_DEFAULT
  return Math.min(DRAWER_MAX, Math.max(DRAWER_MIN, value))
}

type FormatCommand = "bold" | "italic" | "underline"

export function MailSettingsDrawer({
  open,
  initial,
  busy,
  error,
  onClose,
  onSave,
}: {
  open: boolean
  initial: MailSettings | null
  busy: boolean
  error: string | null
  onClose: () => void
  onSave: (form: FormData) => Promise<boolean>
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const signatureImageRef = useRef<HTMLInputElement>(null)
  const signatureRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null)
  const [fullName, setFullName] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [signatureHtml, setSignatureHtml] = useState("")
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [removeAvatar, setRemoveAvatar] = useState(false)
  const [localFile, setLocalFile] = useState<File | null>(null)
  const [signatureBusy, setSignatureBusy] = useState(false)
  const [signatureError, setSignatureError] = useState<string | null>(null)
  const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null)
  const [imageSize, setImageSize] = useState<(typeof IMAGE_SIZES)[number]["id"]>("md")
  const [drawerWidth, setDrawerWidth] = useState(DRAWER_DEFAULT)
  const [linkDraft, setLinkDraft] = useState<{ url: string; text: string } | null>(null)

  useEffect(() => {
    setDrawerWidth(readStoredWidth())
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    if (!open || !initial) return
    setFullName(initial.fullName)
    setDisplayName(initial.displayName)
    setSignatureHtml(initial.signatureHtml || "")
    setPreviewUrl(initial.avatarUrl)
    setRemoveAvatar(false)
    setLocalFile(null)
    setSignatureError(null)
    setSelectedImage(null)
    setLinkDraft(null)
    if (fileRef.current) fileRef.current.value = ""
    if (signatureImageRef.current) signatureImageRef.current.value = ""
    if (signatureRef.current) {
      signatureRef.current.innerHTML = initial.signatureHtml || ""
      normalizeSignatureImages(signatureRef.current)
      setSignatureHtml(signatureRef.current.innerHTML)
    }
  }, [
    open,
    initial?.fullName,
    initial?.displayName,
    initial?.signatureHtml,
    initial?.avatarUrl,
    initial?.mailboxEmail,
  ])

  useEffect(() => {
    if (!localFile) return
    const url = URL.createObjectURL(localFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [localFile])

  function syncSignature() {
    normalizeSignatureImages(signatureRef.current)
    const html = signatureRef.current?.innerHTML ?? ""
    setSignatureHtml(html)
    return html
  }

  function runFormat(command: FormatCommand) {
    signatureRef.current?.focus()
    document.execCommand(command)
    syncSignature()
  }

  function openLinkPopover() {
    const selection = window.getSelection()?.toString() || ""
    setLinkDraft({ url: "https://", text: selection })
  }

  function applyLink() {
    if (!linkDraft) return
    const url = normalizeUrl(linkDraft.url)
    if (!url) return
    signatureRef.current?.focus()
    const selected = window.getSelection()?.toString() || ""
    if (selected) document.execCommand("createLink", false, url)
    else {
      const label = (linkDraft.text || url).replace(/</g, "&lt;").replace(/>/g, "&gt;")
      document.execCommand("insertHTML", false, `<a href="${url.replace(/"/g, "&quot;")}">${label}</a>&nbsp;`)
    }
    setLinkDraft(null)
    syncSignature()
  }

  function applyImageSize(sizeId: (typeof IMAGE_SIZES)[number]["id"], image = selectedImage) {
    if (!image) return
    const size = IMAGE_SIZES.find((item) => item.id === sizeId) ?? IMAGE_SIZES[1]
    image.setAttribute("data-size", size.id)
    image.style.width = `${size.width}px`
    image.style.maxWidth = `${size.width}px`
    image.style.height = "auto"
    image.style.display = "block"
    image.style.verticalAlign = "middle"
    setImageSize(size.id)
    syncSignature()
  }

  async function insertSignatureImage(file: File) {
    setSignatureBusy(true)
    setSignatureError(null)
    try {
      const form = new FormData()
      form.set("image", file)
      const response = await fetch("/api/mail/settings/signature-image", { method: "POST", body: form })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || "Não foi possível carregar a imagem.")
      const editor = signatureRef.current
      if (editor) {
        // Signatures read best as text first and the logo/banner below it, so the
        // image is always appended after the existing text (never at the caret).
        editor.focus()
        const end = document.createRange()
        end.selectNodeContents(editor)
        end.collapse(false)
        const selection = window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(end)
      }
      const width = IMAGE_SIZES.find((item) => item.id === "md")!.width
      document.execCommand(
        "insertHTML",
        false,
        `<div style="margin:0 0 8px 0;"><img src="${String(result.url).replace(/"/g, "&quot;")}" alt="" data-size="md" style="width:${width}px;max-width:${width}px;height:auto;border:0;display:block;" /></div><div><br></div>`,
      )
      syncSignature()
      const images = signatureRef.current?.querySelectorAll("img")
      const last = images?.[images.length - 1] as HTMLImageElement | undefined
      if (last) {
        setSelectedImage(last)
        setImageSize("md")
      }
    } catch (cause) {
      setSignatureError(cause instanceof Error ? cause.message : "Não foi possível carregar a imagem.")
    } finally {
      setSignatureBusy(false)
      if (signatureImageRef.current) signatureImageRef.current.value = ""
    }
  }

  function onSignatureClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target
    if (target instanceof HTMLImageElement) {
      setSelectedImage(target)
      const size = (target.getAttribute("data-size") as typeof imageSize | null) || "md"
      setImageSize(size)
      return
    }
    setSelectedImage(null)
  }

  function startResize(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    dragRef.current = { startX: event.clientX, startWidth: drawerWidth }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveResize(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!dragRef.current) return
    const delta = dragRef.current.startX - event.clientX
    const next = Math.min(DRAWER_MAX, Math.max(DRAWER_MIN, dragRef.current.startWidth + delta))
    setDrawerWidth(next)
  }

  function endResize(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!dragRef.current) return
    const delta = dragRef.current.startX - event.clientX
    const next = Math.min(DRAWER_MAX, Math.max(DRAWER_MIN, dragRef.current.startWidth + delta))
    dragRef.current = null
    event.currentTarget.releasePointerCapture(event.pointerId)
    setDrawerWidth(next)
    window.localStorage.setItem("mail-settings-drawer-width", String(next))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const html = syncSignature()
    const form = new FormData()
    form.set("fullName", fullName.trim())
    form.set("displayName", displayName.trim() || fullName.trim())
    form.set("signatureHtml", html)
    if (removeAvatar) form.set("removeAvatar", "1")
    if (localFile) form.set("avatar", localFile)
    await onSave(form)
  }

  return (
    <dialog
      ref={dialogRef}
      className="drawer mail-settings-drawer"
      style={{ width: `min(100vw, ${drawerWidth}px)` }}
      onClose={onClose}
    >
      <button
        type="button"
        className="mail-settings-resize"
        aria-label="Redimensionar painel de definições"
        title="Arrastar para redimensionar"
        onPointerDown={startResize}
        onPointerMove={moveResize}
        onPointerUp={endResize}
        onPointerCancel={endResize}
      />
      <form className="drawer-panel drawer-form" onSubmit={handleSubmit}>
        <header className="drawer-head">
          <div>
            <h2>Definições</h2>
            <p>Perfil, nome de envio e assinatura.</p>
          </div>
          <button type="button" className="mail-topbar-icon" onClick={onClose} aria-label="Fechar">
            <X aria-hidden="true" />
          </button>
        </header>

        {(error || signatureError) && <p className="drawer-error" role="alert">{error || signatureError}</p>}

        <div className="drawer-body">
          <section className="drawer-section mail-settings-first">
            <h3>Fotografia de perfil</h3>
            <div className="mail-settings-avatar">
              {previewUrl && !removeAvatar ? (
                <img src={previewUrl} alt="" className="mail-settings-avatar-image" />
              ) : (
                <span className="user-avatar mail-settings-avatar-fallback">{initials(fullName || "?")}</span>
              )}
              <div className="mail-settings-avatar-actions">
                <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
                  <Camera aria-hidden="true" /> Alterar
                </button>
                {(previewUrl || localFile) && !removeAvatar && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setLocalFile(null)
                      setRemoveAvatar(true)
                      setPreviewUrl(null)
                      if (fileRef.current) fileRef.current.value = ""
                    }}
                    disabled={busy}
                  >
                    <Trash2 aria-hidden="true" /> Remover
                  </button>
                )}
                <p className="drawer-note">JPEG, PNG, WebP ou GIF · até 2 MB</p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  setLocalFile(file)
                  setRemoveAvatar(false)
                }}
              />
            </div>
          </section>

          <label className="field">
            Nome da conta
            <input
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              minLength={2}
              maxLength={120}
              required
              autoComplete="name"
            />
          </label>

          <label className="field">
            Nome no envio
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              minLength={2}
              maxLength={120}
              required
              autoComplete="off"
            />
            <span className="field-hint">Aparece como remetente: {displayName || fullName || "…"} &lt;{initial?.mailboxEmail ?? "…"}&gt;</span>
          </label>

          <section className="drawer-section">
            <h3>Assinatura</h3>
            <p className="drawer-note">Incluída automaticamente em novas mensagens. A imagem é colocada no fim da assinatura: escreva o texto primeiro e o logotipo fica por baixo.</p>
            <div className="mail-settings-signature-tools" role="toolbar" aria-label="Formatação da assinatura">
              <button type="button" className="compose-tool" title="Negrito" aria-label="Negrito" onClick={() => runFormat("bold")} disabled={busy || signatureBusy}><Bold aria-hidden="true" /></button>
              <button type="button" className="compose-tool" title="Itálico" aria-label="Itálico" onClick={() => runFormat("italic")} disabled={busy || signatureBusy}><Italic aria-hidden="true" /></button>
              <button type="button" className="compose-tool" title="Sublinhado" aria-label="Sublinhado" onClick={() => runFormat("underline")} disabled={busy || signatureBusy}><Underline aria-hidden="true" /></button>
              <span className="compose-format-sep" aria-hidden="true" />
              <button type="button" className={`compose-tool ${linkDraft ? "active" : ""}`} title="Inserir ligação" aria-label="Inserir ligação" onClick={openLinkPopover} disabled={busy || signatureBusy}><Link2 aria-hidden="true" /></button>
              <button type="button" className="compose-tool" title="Inserir imagem" aria-label="Inserir imagem" onClick={() => signatureImageRef.current?.click()} disabled={busy || signatureBusy}><ImagePlus aria-hidden="true" /></button>
            </div>

            {linkDraft && (
              <div className="mail-settings-link-popover" role="dialog" aria-label="Inserir ligação">
                <label>
                  Texto
                  <input value={linkDraft.text} onChange={(event) => setLinkDraft({ ...linkDraft, text: event.target.value })} placeholder="Texto visível" />
                </label>
                <label>
                  Endereço
                  <input
                    value={linkDraft.url}
                    onChange={(event) => setLinkDraft({ ...linkDraft, url: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault()
                        applyLink()
                      }
                    }}
                    placeholder="https://exemplo.com"
                    autoFocus
                  />
                </label>
                <div className="compose-link-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => setLinkDraft(null)}>Cancelar</button>
                  <button type="button" className="btn btn-primary" onClick={applyLink}>Aplicar</button>
                </div>
              </div>
            )}

            {selectedImage && (
              <div className="mail-settings-image-size" role="group" aria-label="Tamanho da imagem">
                <span>Tamanho da imagem</span>
                {IMAGE_SIZES.map((size) => (
                  <button
                    key={size.id}
                    type="button"
                    className={imageSize === size.id ? "active" : ""}
                    onClick={() => applyImageSize(size.id)}
                  >
                    {size.label}
                  </button>
                ))}
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    selectedImage.remove()
                    setSelectedImage(null)
                    syncSignature()
                  }}
                >
                  Remover
                </button>
              </div>
            )}

            <div
              ref={signatureRef}
              className={`mail-settings-signature ${!signatureHtml ? "is-empty" : ""}`}
              contentEditable
              role="textbox"
              aria-multiline="true"
              aria-label="Assinatura de e-mail"
              data-placeholder="Ex.: Cumprimentos,&#10;O seu nome"
              suppressContentEditableWarning
              onInput={syncSignature}
              onClick={onSignatureClick}
            />
            <input
              ref={signatureImageRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void insertSignatureImage(file)
              }}
            />
            <p className="drawer-note">
              {signatureBusy
                ? "A carregar imagem…"
                : "Clique numa imagem para ajustar o tamanho. Arraste a margem esquerda do painel para redimensionar."}
            </p>
          </section>
        </div>

        <footer className="drawer-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy || signatureBusy}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={busy || signatureBusy}>{busy ? "A guardar…" : "Guardar"}</button>
        </footer>
      </form>
    </dialog>
  )
}

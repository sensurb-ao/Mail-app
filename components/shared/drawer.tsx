"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { X } from "lucide-react"

export function Drawer({ open, title, description, error, onClose, children }: {
  open: boolean
  title: string
  description?: string
  error?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby="drawer-title"
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      {open && (
        <div className="drawer-panel">
          <header className="drawer-head">
            <div>
              <h2 id="drawer-title">{title}</h2>
              {description && <p>{description}</p>}
            </div>
            <button type="button" className="icon-action" aria-label="Fechar" onClick={onClose}><X aria-hidden="true" /></button>
          </header>
          {error && <p className="drawer-error" role="alert">{error}</p>}
          {children}
        </div>
      )}
    </dialog>
  )
}

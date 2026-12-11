"use client"

import { useCallback, useEffect, useState } from "react"
import { CheckCircle2, CircleAlert, X } from "lucide-react"

export type Toast = {
  tone: "success" | "error"
  message: string
  action?: { label: string; onClick: () => void }
}

export function useToast() {
  const [toast, setToast] = useState<Toast | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), toast.action ? 9000 : 5000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const show = useCallback((next: Toast) => setToast(next), [])
  const dismiss = useCallback(() => setToast(null), [])
  return { toast, show, dismiss }
}

export function ToastRegion({ toast, onDismiss }: { toast: Toast | null; onDismiss: () => void }) {
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {toast && (
        <div className={`toast ${toast.tone}`}>
          {toast.tone === "success" ? <CheckCircle2 aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
          <span>{toast.message}</span>
          {toast.action && (
            <button type="button" className="toast-action" onClick={() => { toast.action?.onClick(); onDismiss() }}>{toast.action.label}</button>
          )}
          <button type="button" className="toast-close" aria-label="Fechar aviso" onClick={onDismiss}><X aria-hidden="true" /></button>
        </div>
      )}
    </div>
  )
}

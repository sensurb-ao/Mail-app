"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, LogIn } from "lucide-react"
import { AuthLockup, AuthShell } from "@/components/shared/auth-shell"

type Invitation = { name: string; mailbox: string | null; role: "admin" | "user"; organization: string }

export function AcceptInvitation({ token }: { token: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState("")
  const [submitError, setSubmitError] = useState("")
  const [reveal, setReveal] = useState(false)
  const { data, error, isLoading } = useSWR<Invitation>(`/api/invitations/${encodeURIComponent(token)}`, async (url: string) => {
    const response = await fetch(url, { cache: "no-store" })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Este convite já não é válido.")
    return result
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setNotice("")
    setSubmitError("")
    const form = new FormData(event.currentTarget)
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: form.get("password") }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Não foi possível activar esta conta.")
      setNotice("Conta activada. A redireccionar para o início de sessão…")
      router.push("/?activated=1")
      router.refresh()
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : "Não foi possível activar esta conta.")
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthShell>
      <AuthLockup />
      <p className="auth-eyebrow">Convite</p>
      <h1 className="auth-heading">Active a sua conta</h1>
      {isLoading && <div className="auth-intro"><p>A verificar o seu convite…</p></div>}
      {error && <p className="form-error" role="alert">{error.message}</p>}
      {data && (
        <>
          <div className="auth-intro">
            <p>
              Olá {data.name}. Defina uma palavra-passe para entrar em <strong>{data.organization}</strong>
              {data.role === "admin" && data.mailbox
                ? <> como administrador(a) e activar <strong>{data.mailbox}</strong></>
                : data.mailbox
                  ? <> e activar o endereço <strong>{data.mailbox}</strong></>
                  : " como administrador(a)"}.
            </p>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <div className="auth-field">
              <label htmlFor="invite-password">Palavra-passe</label>
              <div className="auth-input">
                <input id="invite-password" name="password" type={reveal ? "text" : "password"} minLength={12} maxLength={128} autoComplete="new-password" placeholder="Mínimo 12 caracteres" required />
                <button
                  type="button"
                  className="auth-reveal"
                  onClick={() => setReveal((value) => !value)}
                  aria-label={reveal ? "Ocultar palavra-passe" : "Mostrar palavra-passe"}
                  title={reveal ? "Ocultar palavra-passe" : "Mostrar palavra-passe"}
                >
                  {reveal ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
              <span className="field-help">Utilize pelo menos 12 caracteres.</span>
            </div>
            {submitError && <p role="alert" className="form-error">{submitError}</p>}
            {notice && <p role="status" className="inline-notice">{notice}</p>}
            <button className="auth-submit" type="submit" disabled={pending}>
              <LogIn aria-hidden="true" />
              {pending ? "A activar…" : "Activar conta"}
            </button>
          </form>
        </>
      )}
      <p className="auth-footnote"><a href="/">Voltar ao início de sessão</a></p>
    </AuthShell>
  )
}

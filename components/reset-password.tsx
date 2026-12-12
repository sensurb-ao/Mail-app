"use client"

import { FormEvent, useState } from "react"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, ShieldCheck } from "lucide-react"
import { AuthLockup, AuthShell } from "@/components/shared/auth-shell"
import { createClient } from "@/lib/supabase/client"

export function ResetPassword() {
  const router = useRouter()
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [reveal, setReveal] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get("password") || "")
    const confirmation = String(form.get("confirmation") || "")
    if (password.length < 12 || password !== confirmation) {
      setError(password.length < 12 ? "Utilize pelo menos 12 caracteres." : "As palavras-passe não coincidem.")
      return
    }
    setPending(true)
    setError("")
    const { error: updateError } = await createClient().auth.updateUser({ password })
    setPending(false)
    if (updateError) {
      setError("A ligação segura de reposição é inválida ou expirou. Peça uma nova ao seu administrador.")
      return
    }
    router.push("/")
    router.refresh()
  }

  return (
    <AuthShell>
      <AuthLockup />
      <p className="auth-eyebrow">Segurança da conta</p>
      <h1 className="auth-heading">Definir nova palavra-passe</h1>
      <div className="auth-intro">
        <p>Escolha uma palavra-passe forte para recuperar o acesso à sua conta.</p>
      </div>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="reset-password">Nova palavra-passe</label>
          <div className="auth-input">
            <input id="reset-password" name="password" type={reveal ? "text" : "password"} minLength={12} maxLength={128} autoComplete="new-password" placeholder="Mínimo 12 caracteres" required />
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
        </div>
        <div className="auth-field">
          <label htmlFor="reset-confirmation">Confirmar palavra-passe</label>
          <div className="auth-input">
            <input id="reset-confirmation" name="confirmation" type={reveal ? "text" : "password"} minLength={12} maxLength={128} autoComplete="new-password" placeholder="Repita a palavra-passe" required />
          </div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={pending}>
          <ShieldCheck aria-hidden="true" />
          {pending ? "A actualizar…" : "Actualizar palavra-passe"}
        </button>
      </form>
      <p className="auth-footnote"><a href="/">Voltar ao início de sessão</a></p>
    </AuthShell>
  )
}

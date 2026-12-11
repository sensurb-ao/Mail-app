"use client"

import { FormEvent, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

export function ResetPassword() {
  const router = useRouter()
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)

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

  return <main className="platform-login"><section className="login-card" aria-labelledby="reset-title"><img className="brand-mark" src="/pinpoint-icon.png" alt="Pinpoint" width={36} height={36} /><p className="eyebrow">SEGURANÇA DA CONTA</p><h1 id="reset-title">Defina uma nova palavra-passe</h1><p className="login-subtitle">Escolha uma palavra-passe forte para recuperar o acesso à sua caixa de e-mail.</p><form className="platform-form" onSubmit={submit}><label htmlFor="reset-password">Nova palavra-passe</label><input id="reset-password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /><label htmlFor="reset-confirmation">Confirmar palavra-passe</label><input id="reset-confirmation" name="confirmation" type="password" minLength={12} maxLength={128} autoComplete="new-password" required />{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-action" disabled={pending}>{pending ? "A actualizar…" : "Actualizar palavra-passe"}</button></form></section></main>
}

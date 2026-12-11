"use client"

import { FormEvent, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

export function LoginScreen() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError("")
    const { error: authError } = await createClient().auth.signInWithPassword({ email, password })
    setPending(false)
    if (authError) {
      setError(authError.message.toLowerCase().includes("confirm") ? "Confirme o seu e-mail antes de entrar." : "E-mail ou palavra-passe inválidos.")
      return
    }
    router.refresh()
  }

  return (
    <main className="platform-login">
      <section className="login-card" aria-labelledby="login-title">
        <img className="brand-mark" src="/pinpoint-icon.png" alt="Pinpoint" width={36} height={36} />
        <p className="eyebrow">MAILROOM · ESPAÇO DE TRABALHO</p>
        <h1 id="login-title">Entrar na sua caixa de e-mail</h1>
        <p className="login-subtitle">Aceda ao espaço de e-mail seguro da sua organização.</p>
        <form className="platform-form" onSubmit={submit}>
          <label htmlFor="login-email">E-mail profissional</label>
          <input id="login-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="login-password">Palavra-passe</label>
          <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-action" type="submit" disabled={pending}>{pending ? "A entrar…" : "Entrar"}</button>
        </form>
        <p className="login-footnote">As contas são criadas pelo administrador da sua organização.</p>
      </section>
    </main>
  )
}

"use client"

import { FormEvent, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

export function PlatformAdminLogin() {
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
      setError("Credenciais de administrador do sistema inválidas.")
      return
    }
    router.push("/platform/setup")
    router.refresh()
  }

  return (
    <main className="platform-login">
      <section className="login-card" aria-labelledby="platform-login-title">
        <img className="brand-mark" src="/pinpoint-icon.png" alt="Pinpoint" width={36} height={36} />
        <p className="eyebrow">ACESSO RESTRITO</p>
        <h1 id="platform-login-title">Provisionamento da plataforma</h1>
        <p className="login-subtitle">Área privada do super administrador da plataforma. A gestão de organizações e caixas de e-mail acontece dentro de cada organização.</p>
        <form className="platform-form" onSubmit={submit}>
          <label htmlFor="platform-login-email">E-mail</label>
          <input id="platform-login-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="platform-login-password">Palavra-passe</label>
          <input id="platform-login-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-action" type="submit" disabled={pending}>{pending ? "A entrar…" : "Entrar como super admin"}</button>
        </form>
        <p className="login-footnote">O acesso é limitado a contas de administrador da plataforma provisionadas separadamente.</p>
      </section>
    </main>
  )
}

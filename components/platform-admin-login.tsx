"use client"

import { FormEvent, useState } from "react"
import { useRouter } from "next/navigation"
import { AtSign, Eye, EyeOff, LogIn } from "lucide-react"
import { AuthLockup, AuthShell } from "@/components/shared/auth-shell"
import { createClient } from "@/lib/supabase/client"

export function PlatformAdminLogin() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [reveal, setReveal] = useState(false)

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
    <AuthShell>
      <AuthLockup />
      <p className="auth-eyebrow">Acesso restrito</p>
      <h1 className="auth-heading">Administração da plataforma</h1>
      <div className="auth-intro">
        <p>Área privada para provisionamento de organizações. A gestão de pessoas e correio acontece dentro de cada organização.</p>
      </div>
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="platform-login-email">Email</label>
          <div className="auth-input">
            <input id="platform-login-email" type="email" autoComplete="username" placeholder="admin@pinpoint.co.ao" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <AtSign aria-hidden="true" />
          </div>
        </div>
        <div className="auth-field">
          <label htmlFor="platform-login-password">Palavra-passe</label>
          <div className="auth-input">
            <input id="platform-login-password" type={reveal ? "text" : "password"} autoComplete="current-password" placeholder="••••••••" value={password} onChange={(event) => setPassword(event.target.value)} required />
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
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="auth-submit" type="submit" disabled={pending}>
          <LogIn aria-hidden="true" />
          {pending ? "A entrar…" : "Entrar"}
        </button>
      </form>
      <p className="auth-footnote">
        Acesso limitado a administradores da plataforma. <a href="/">Voltar ao portal principal</a>
      </p>
    </AuthShell>
  )
}

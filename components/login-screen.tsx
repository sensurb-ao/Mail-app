"use client"

import { FormEvent, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { AtSign, Building2, Eye, EyeOff, LogIn, Users } from "lucide-react"
import { AuthLockup, AuthShell } from "@/components/shared/auth-shell"
import { createClient } from "@/lib/supabase/client"

type Portal = "empresa" | "funcionarios"

export function LoginScreen() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [pending, setPending] = useState(false)
  const [mode, setMode] = useState<"login" | "forgot">("login")
  const [portal, setPortal] = useState<Portal>("empresa")
  const [reveal, setReveal] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get("activated") === "1") {
      setNotice("Conta activada com sucesso. Inicie sessão com a sua palavra-passe.")
    }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError("")
    setNotice("")
    const supabase = createClient()
    if (mode === "forgot") {
      const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "")
      const origin = configured
        || (process.env.NODE_ENV === "production" ? "https://email.pinpoint.co.ao" : window.location.origin)
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: new URL("/auth/callback?next=/auth/reset-password", origin).toString(),
      })
      setPending(false)
      if (resetError) {
        setError("Não foi possível enviar a ligação de reposição. Verifique o e-mail e tente novamente.")
        return
      }
      setNotice("Se existir uma conta com este e-mail, enviámos uma ligação para definir uma nova palavra-passe.")
      return
    }
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
    setPending(false)
    if (authError) {
      setError(authError.message.toLowerCase().includes("confirm") ? "Confirme o seu e-mail antes de entrar." : "E-mail ou palavra-passe inválidos.")
      return
    }
    router.refresh()
  }

  function startForgot() {
    setMode("forgot")
    setError("")
    setNotice("")
    setReveal(false)
  }

  function backToLogin() {
    setMode("login")
    setError("")
    setNotice("")
  }

  return (
    <AuthShell>
      <AuthLockup />

      <p className="auth-eyebrow">{mode === "forgot" ? "Recuperação de acesso" : "Portal PinPoint"}</p>
      <h1 className="auth-heading">
        {mode === "forgot" ? "Recuperar palavra-passe" : "Bem-vindo de volta"}
      </h1>
      <div className="auth-intro">
        <p>
          {mode === "forgot"
            ? "Indique o e-mail da sua conta para receber uma ligação segura."
            : portal === "empresa"
              ? "Aceda à gestão da sua organização."
              : "Aceda ao correio da sua organização."}
        </p>
      </div>

      {mode === "login" && (
        <div className="auth-tabs" role="tablist" aria-label="Tipo de acesso">
          <button type="button" role="tab" aria-selected={portal === "empresa"} className={portal === "empresa" ? "active" : ""} onClick={() => setPortal("empresa")}>
            <Building2 aria-hidden="true" /> Empresa
          </button>
          <button type="button" role="tab" aria-selected={portal === "funcionarios"} className={portal === "funcionarios" ? "active" : ""} onClick={() => setPortal("funcionarios")}>
            <Users aria-hidden="true" /> Funcionários
          </button>
        </div>
      )}

      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="login-email">Email corporativo</label>
          <div className="auth-input">
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              placeholder="nome@empresa.ao"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
            <AtSign aria-hidden="true" />
          </div>
        </div>

        {mode === "login" && (
          <div className="auth-field">
            <div className="auth-label-row">
              <label htmlFor="login-password">Palavra-passe</label>
              <button type="button" onClick={startForgot}>Esqueceu-se da palavra-passe?</button>
            </div>
            <div className="auth-input">
              <input
                id="login-password"
                type={reveal ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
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
        )}

        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="inline-notice" role="status">{notice}</p>}

        <button className="auth-submit" type="submit" disabled={pending}>
          <LogIn aria-hidden="true" />
          {pending ? "A processar…" : mode === "forgot" ? "Enviar ligação de reposição" : "Entrar"}
        </button>
      </form>

      <p className="auth-footnote">
        {mode === "forgot"
          ? <button type="button" className="link-action" onClick={backToLogin}>Voltar ao início de sessão</button>
          : "O seu perfil de acesso é definido pela organização."}
      </p>
    </AuthShell>
  )
}

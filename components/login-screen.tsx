"use client"

import { FormEvent, useState } from "react"
import Link from "next/link"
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
      setError(authError.message.toLowerCase().includes("confirm") ? "Confirm your email before signing in." : "Invalid email or password.")
      return
    }
    router.refresh()
  }

  return (
    <main className="platform-login">
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand-mark" aria-hidden="true">M</div>
        <p className="eyebrow">MAILROOM · WORKSPACE</p>
        <h1 id="login-title">Sign in to your inbox</h1>
        <p className="login-subtitle">Access your organization&apos;s secure email workspace.</p>
        <form className="platform-form" onSubmit={submit}>
          <label htmlFor="login-email">Work email</label>
          <input id="login-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="login-password">Password</label>
          <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-action" type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="login-footnote">Accounts are provisioned by your organization administrator.</p>
        <Link className="presentation-entry" href="/presentation">Preview system interfaces</Link>
        <a className="text-action setup-back" href="/platform/setup">Platform operator provisioning</a>
      </section>
    </main>
  )
}

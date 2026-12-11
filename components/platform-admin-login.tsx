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
      setError("Invalid system administrator credentials.")
      return
    }
    router.push("/platform/setup")
    router.refresh()
  }

  return (
    <main className="platform-login">
      <section className="login-card" aria-labelledby="platform-login-title">
        <div className="brand-mark" aria-hidden="true">M</div>
        <p className="eyebrow">RESTRICTED ACCESS</p>
        <h1 id="platform-login-title">Platform provisioning</h1>
        <p className="login-subtitle">Private area for the platform super administrator. Organization and mailbox management happens inside each organization.</p>
        <form className="platform-form" onSubmit={submit}>
          <label htmlFor="platform-login-email">Email</label>
          <input id="platform-login-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="platform-login-password">Password</label>
          <input id="platform-login-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-action" type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in as superadmin"}</button>
        </form>
        <p className="login-footnote">Access is limited to separately provisioned platform administrator accounts.</p>
      </section>
    </main>
  )
}

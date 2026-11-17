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
      setError(password.length < 12 ? "Use at least 12 characters." : "Passwords do not match.")
      return
    }
    setPending(true)
    setError("")
    const { error: updateError } = await createClient().auth.updateUser({ password })
    setPending(false)
    if (updateError) {
      setError("The secure reset link is invalid or expired. Request a new one from your administrator.")
      return
    }
    router.push("/")
    router.refresh()
  }

  return <main className="platform-login"><section className="login-card" aria-labelledby="reset-title"><div className="brand-mark" aria-hidden="true">M</div><p className="eyebrow">ACCOUNT SECURITY</p><h1 id="reset-title">Set a new password</h1><p className="login-subtitle">Choose a strong password to regain access to your mailbox.</p><form className="platform-form" onSubmit={submit}><label htmlFor="reset-password">New password</label><input id="reset-password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /><label htmlFor="reset-confirmation">Confirm password</label><input id="reset-confirmation" name="confirmation" type="password" minLength={12} maxLength={128} autoComplete="new-password" required />{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-action" disabled={pending}>{pending ? "Updating…" : "Update password"}</button></form></section></main>
}

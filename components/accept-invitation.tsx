"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"

type Invitation = { name: string; mailbox: string | null; role: "admin" | "user"; organization: string }

export function AcceptInvitation({ token }: { token: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState("")
  const { data, error, isLoading } = useSWR<Invitation>(`/api/invitations/${encodeURIComponent(token)}`, async (url: string) => {
    const response = await fetch(url, { cache: "no-store" })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "This invitation is no longer valid.")
    return result
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    setPending(true)
    setNotice("")
    const form = new FormData(formElement)
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: form.get("password") }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not activate this account.")
      setNotice("Account activated. Sign in to continue.")
      router.push("/")
      router.refresh()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not activate this account.")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="platform-login">
      <section className="login-card" aria-labelledby="invite-title">
        <div className="brand-mark" aria-hidden="true">M</div>
        <p className="eyebrow">MAILROOM · INVITATION</p>
        <h1 id="invite-title">Activate your account</h1>
        {isLoading && <p className="login-subtitle">Checking invitation…</p>}
        {error && <p className="form-error" role="alert">{error.message}</p>}
        {data && <>
          <p className="login-subtitle">{data.name}, set a password to join <strong>{data.organization}</strong>{data.mailbox ? <> and activate <strong>{data.mailbox}</strong></> : " as an administrator"}.</p>
          <form className="platform-form" onSubmit={submit}>
            <label htmlFor="invite-password">Password</label>
            <input id="invite-password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required />
            <p className="field-help">Use at least 12 characters.</p>
            {notice && <p role="status" className="inline-notice">{notice}</p>}
            <button className="primary-action" type="submit" disabled={pending}>{pending ? "Activating…" : "Activate account"}</button>
          </form>
        </>}
        <a className="text-action setup-back" href="/">Back to sign in</a>
      </section>
    </main>
  )
}

"use client"

import { FormEvent, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

export function PlatformProvisioner({ configured }: { configured: boolean }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const secret = String(data.get("setupSecret") || "")
    setPending(true)
    setNotice("")
    try {
      const response = await fetch("/api/platform/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-platform-setup-secret": secret },
        body: JSON.stringify({
          organizationName: data.get("organizationName"),
          fullName: data.get("fullName"),
          personalEmail: data.get("personalEmail"),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Organization setup failed.")
      form.reset()
      setNotice("Organization created. The administrator invitation was sent to the personal email address.")
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Organization setup failed.")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="platform-login">
      <section className="login-card setup-card" aria-labelledby="setup-title">
        <div className="brand-mark" aria-hidden="true">M</div>
        <p className="eyebrow">PRIVATE PLATFORM SETUP</p>
        <h1 id="setup-title">Provision an organization</h1>
        <p className="login-subtitle">Only operators with the server-side setup secret can create a tenant. The first administrator receives a one-time invitation and sets their own password.</p>
        {configured ? <form className="platform-form" onSubmit={submit}>
          <label htmlFor="setup-secret">Platform setup secret</label>
          <input id="setup-secret" name="setupSecret" type="password" autoComplete="new-password" required />
          <label htmlFor="organization-name">Organization name</label>
          <input id="organization-name" name="organizationName" minLength={2} maxLength={120} required />
          <label htmlFor="admin-name">Administrator name</label>
          <input id="admin-name" name="fullName" minLength={2} maxLength={120} required />
          <label htmlFor="admin-email">Administrator personal email</label>
          <input id="admin-email" name="personalEmail" type="email" autoComplete="email" required />
          {notice && <p className="inline-notice" role="status">{notice}</p>}
          <button className="primary-action" disabled={pending}>{pending ? "Creating organization…" : "Create organization and invite admin"}</button>
        </form> : <p className="inline-notice" role="status">Organization provisioning is disabled until the private platform setup secret is configured for this project.</p>}
        <p className="field-help">No public signup is enabled. Invitation links expire after 72 hours and are single-use.</p>
        <a className="text-action setup-back" href="/">Back to sign in</a>
        <Link className="presentation-entry" href="/presentation">Preview system interfaces</Link>
      </section>
    </main>
  )
}

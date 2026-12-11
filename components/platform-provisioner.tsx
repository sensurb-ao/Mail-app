"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { LocalTime } from "@/components/shared/local-time"

type PlatformOrganization = {
  id: string
  name: string
  createdAt: string
  members: number
  admins: number
  domains: number
  verifiedDomains: number
  mailboxes: number
  assignedMailboxes: number
}

type PlatformOverview = { organizations: PlatformOrganization[] }

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Could not load organizations.")
  return data as PlatformOverview
}

export function PlatformProvisioner() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState("")
  const { data, error, isLoading, mutate } = useSWR<PlatformOverview>("/api/platform/organizations", fetcher)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const payload = Object.fromEntries(new FormData(form).entries())
    setPending(true)
    setNotice("")
    try {
      const response = await fetch("/api/platform/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Organization setup failed.")
      form.reset()
      setNotice("Organization created. The administrator invitation was sent to the personal email address.")
      await mutate()
      router.refresh()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Organization setup failed.")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="platform-shell platform-workspace">
      <header className="platform-topbar">
        <div className="platform-brand">
          <span className="brand-mark" aria-hidden="true">M</span>
          <span>mailroom</span>
          <span className="brand-module">Platform</span>
        </div>
        <div className="org-switcher">Provisioning</div>
        <div className="platform-user">
          <span>Super Admin</span>
          <form action="/auth/signout?next=/platform/login" method="post">
            <button className="quiet-button" type="submit">Sign out</button>
          </form>
        </div>
      </header>

      <section className="platform-content">
        <div className="page-heading">
          <div>
            <p className="eyebrow">PLATFORM / PROVISIONING</p>
            <h1>Organizations</h1>
            <p className="muted">Provision tenants and follow their operational status. Message content is never available here.</p>
          </div>
        </div>

        <section className="panel">
          <div className="panel-head"><div><h2>Register an organization</h2><p>Creates the tenant and invites its first administrator. Domains and mailboxes are configured inside the organization afterwards.</p></div></div>
          <form className="form-row" onSubmit={submit}>
            <label className="field">Organization name<input name="organizationName" placeholder="Organization name" minLength={2} maxLength={120} required /></label>
            <label className="field">Administrator name<input name="fullName" placeholder="Full name" minLength={2} maxLength={120} required /></label>
            <label className="field">Administrator personal email<input name="personalEmail" type="email" placeholder="name@example.com" autoComplete="email" required /></label>
            <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Creating…" : "Create organization"}</button>
          </form>
          {notice && <p className="inline-notice" role="status">{notice}</p>}
          <p className="field-help">Invitation links are single-use and expire after 72 hours.</p>
        </section>

        <section className="panel">
          <div className="panel-head"><div><h2>Provisioned organizations</h2><p>Metadata only — people, domains and addresses reported by each tenant.</p></div><span className="count-chip">{data?.organizations.length ?? 0}</span></div>
          {error && <p className="inline-error" role="alert">{error.message}</p>}
          {isLoading && <p className="muted">Loading organizations…</p>}
          {data && <div className="data-table platform-table" role="table">
            <div className="table-head" role="row">
              <span role="columnheader">Organization</span>
              <span role="columnheader">People</span>
              <span role="columnheader">Domains</span>
              <span role="columnheader">Mailboxes</span>
              <span role="columnheader">Created</span>
            </div>
            {data.organizations.map((organization) => (
              <div className="table-row" role="row" key={organization.id}>
                <span className="cell-primary" data-label="Organization">{organization.name}<small>{organization.admins} administrator{organization.admins === 1 ? "" : "s"}</small></span>
                <span data-label="People">{organization.members}</span>
                <span data-label="Domains">{organization.verifiedDomains} / {organization.domains} verified</span>
                <span data-label="Mailboxes">{organization.assignedMailboxes} / {organization.mailboxes} assigned</span>
                <span data-label="Created"><LocalTime value={organization.createdAt} format="date" /></span>
              </div>
            ))}
            {!data.organizations.length && <p className="empty-row">No organizations provisioned yet.</p>}
          </div>}
        </section>
      </section>
    </main>
  )
}

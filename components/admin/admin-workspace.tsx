"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { CheckCircle2, CircleAlert } from "lucide-react"
import { AdminLayout } from "./admin-layout"
import type { AdminSection } from "./admin-sidebar"
import { LocalTime } from "@/components/shared/local-time"
import { getAdminAttention } from "@/lib/admin-attention"

export type AdminIdentity = {
  userId: string
  organizationId: string
  fullName: string
  email: string
  organizationName: string
  resendWebhookConfigured: boolean
}

export type AdminOverview = {
  members: Array<{ id: string; user_id: string; full_name: string; personal_email: string; role: string; status: string; created_at: string }>
  mailboxes: Array<{ id: string; email: string; display_name: string; status: string; assigned_user_id: string | null; organization_domains?: { domain: string } | null }>
  domains: Array<{ id: string; domain: string; status: string; spf_status: string; dkim_status: string; mx_status: string; dns_records: Array<{ name?: string; record?: string; type?: string; value?: string; ttl?: string | number; status?: string }> }>
  incomingCount: number
  outgoingCount: number
  activity: Array<{ id: string; action: string; resource_type: string; created_at: string; metadata: Record<string, string> }>
}

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Could not load organization data.")
  return data as AdminOverview
}

const sectionCopy: Record<AdminSection, { eyebrow: string; description: string }> = {
  Overview: { eyebrow: "ORGANIZATION OVERVIEW", description: "A single view of the state of your organization. Message content is never included." },
  Domains: { eyebrow: "ORGANIZATION / DELIVERY", description: "Connect domains and keep their DNS records verified." },
  "Email Addresses": { eyebrow: "ORGANIZATION / ADDRESSES", description: "Create organizational addresses and see who they are assigned to." },
  Users: { eyebrow: "ORGANIZATION / PEOPLE", description: "Invite people, assign mailboxes and manage access." },
  Activity: { eyebrow: "ORGANIZATION / ACTIVITY", description: "Administrative events recorded for this organization." },
  Settings: { eyebrow: "ORGANIZATION / SETTINGS", description: "Manage the details of your organization." },
}

export function AdminWorkspace({ identity }: { identity: AdminIdentity }) {
  const router = useRouter()
  const { data, error, isLoading, mutate } = useSWR<AdminOverview>("/api/admin/overview", fetcher, {
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
  })
  const [section, setSection] = useState<AdminSection>("Overview")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>, endpoint: string) {
    event.preventDefault()
    const formElement = event.currentTarget
    setBusy(true)
    setNotice("")
    const payload = Object.fromEntries(new FormData(formElement).entries())
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Request failed.")
      setNotice("Saved successfully.")
      formElement.reset()
      await mutate()
      if (endpoint.endsWith("/settings")) router.refresh()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Request failed.")
    } finally {
      setBusy(false)
    }
  }

  async function verifyDomain(id: string) {
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch(`/api/admin/domains/${id}/verify`, { method: "POST" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Verification check failed.")
      setNotice("DNS status updated.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Verification check failed.")
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    await fetch("/auth/signout", { method: "POST" })
    router.refresh()
  }

  async function manageMember(id: string, action: "suspend" | "restore" | "reset") {
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch(`/api/admin/members/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Member action failed.")
      setNotice(action === "reset" ? "A reset link was sent to the member's personal email." : "Member access updated.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Member action failed.")
    } finally {
      setBusy(false)
    }
  }

  async function updateMember(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries())
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch(`/api/admin/members/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, action: "update" }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Member update failed.")
      setNotice(result.emailChanged ? "Member updated. The new email may need confirmation." : "Member details updated.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Member update failed.")
    } finally {
      setBusy(false)
    }
  }

  const heading = section === "Overview" ? identity.organizationName : section
  const copy = sectionCopy[section]

  return (
    <AdminLayout identity={identity} section={section} onSectionChange={setSection} onSignOut={signOut}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{heading}</h1>
          <p className="muted">{copy.description}</p>
        </div>
      </div>
      {notice && <p className="inline-notice" role="status">{notice}</p>}
      {error && <p className="inline-error" role="alert">{error.message}</p>}
      {isLoading && <p className="muted">Loading organization data…</p>}

      {data && section === "Overview" && <Overview data={data} identity={identity} onNavigate={setSection} />}

      {data && section === "Domains" && (
        <section className="panel">
          <div className="panel-head"><div><h2>Organization domains</h2><p>DNS records are reported by the delivery provider and refreshed on request.</p></div></div>
          <form className="form-row form-row-inset" onSubmit={(event) => submit(event, "/api/admin/domains")}>
            <label className="field">Domain name<input name="domain" placeholder="company.com" required autoComplete="url" /></label>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Working…" : "Add domain"}</button>
          </form>
          <div className="data-table domain-table" role="table">
            <div className="table-head" role="row"><span role="columnheader">Domain</span><span role="columnheader">Status</span><span role="columnheader">DNS</span><span role="columnheader" className="cell-right">Actions</span></div>
            {data.domains.map((domain) => (
              <div className="table-group" key={domain.id}>
                <div className="table-row" role="row">
                  <span className="cell-primary" data-label="Domain">{domain.domain}</span>
                  <span data-label="Status"><span className={`state-pill ${domain.status}`}>{domain.status}</span></span>
                  <span className="cell-muted" data-label="DNS">SPF {domain.spf_status} · DKIM {domain.dkim_status} · MX {domain.mx_status}</span>
                  <span className="row-actions cell-right">
                    <button type="button" className="btn btn-small" disabled={busy} onClick={() => verifyDomain(domain.id)}>Refresh status</button>
                  </span>
                </div>
                <details className="table-details">
                  <summary>DNS records for {domain.domain}</summary>
                  {domain.dns_records?.length ? (
                    <div className="dns-scroll"><div className="dns-table">
                      <div className="dns-head"><span>Type</span><span>Name</span><span>Value</span><span>Status</span></div>
                      {domain.dns_records.map((record, index) => (
                        <div className="dns-row" key={`${record.type}-${record.name}-${index}`}>
                          <span>{record.type || "DNS"}</span><span>{record.name || "@"}</span><code>{record.value || record.record || "—"}</code><span>{record.status || "pending"}</span>
                        </div>
                      ))}
                    </div></div>
                  ) : <p className="empty-row">DNS instructions appear once the domain is created with the provider.</p>}
                  {(domain.status !== "verified" || domain.mx_status !== "verified") && <p className="inline-hint">Inbound delivery stays paused until the domain and its MX record are both verified.</p>}
                </details>
              </div>
            ))}
            {!data.domains.length && <p className="empty-row">No domains yet. Add one to start creating mailboxes.</p>}
          </div>
        </section>
      )}

      {data && section === "Email Addresses" && (
        <section className="panel">
          <div className="panel-head"><div><h2>Organizational addresses</h2><p>New addresses can only use a verified domain.</p></div></div>
          <form className="form-row form-row-inset" onSubmit={(event) => submit(event, "/api/admin/mailboxes")}>
            <label className="field">Address<input name="localPart" placeholder="jane.doe" required /></label>
            <label className="field">Display name<input name="displayName" placeholder="Jane Doe" required /></label>
            <label className="field">Verified domain
              <select name="domainId" required defaultValue="">
                <option value="" disabled>Select domain</option>
                {data.domains.filter((domain) => domain.status === "verified").map((domain) => <option key={domain.id} value={domain.id}>{domain.domain}</option>)}
              </select>
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy || !data.domains.some((domain) => domain.status === "verified")}>{busy ? "Working…" : "Create address"}</button>
          </form>
          <div className="data-table mailbox-table" role="table">
            <div className="table-head" role="row"><span role="columnheader">Address</span><span role="columnheader">Display name</span><span role="columnheader">Assignment</span><span role="columnheader">Status</span></div>
            {data.mailboxes.map((box) => (
              <div className="table-row" role="row" key={box.id}>
                <span className="cell-primary" data-label="Address">{box.email}</span>
                <span data-label="Display name">{box.display_name}<small>{box.organization_domains?.domain}</small></span>
                <span data-label="Assignment">{box.assigned_user_id ? "Assigned" : "Available"}</span>
                <span data-label="Status"><span className={`state-pill ${box.status}`}>{box.status}</span></span>
              </div>
            ))}
            {!data.mailboxes.length && <p className="empty-row">No addresses created yet.</p>}
          </div>
        </section>
      )}

      {data && section === "Users" && (
        <section className="panel">
          <div className="panel-head"><div><h2>People</h2><p>Invitation links are single-use and expire after 72 hours.</p></div></div>
          <form className="form-row form-row-inset" onSubmit={(event) => submit(event, "/api/admin/invitations")}>
            <label className="field">Full name<input name="fullName" required /></label>
            <label className="field">Personal email<input name="personalEmail" type="email" required /></label>
            <label className="field">Mailbox
              <select name="mailboxId" defaultValue="">
                <option value="">No mailbox</option>
                {data.mailboxes.filter((box) => !box.assigned_user_id && box.status === "active").map((box) => <option key={box.id} value={box.id}>{box.email}</option>)}
              </select>
            </label>
            <label className="field">Role
              <select name="role" defaultValue="user"><option value="user">User</option><option value="admin">Administrator</option></select>
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Sending…" : "Send invitation"}</button>
          </form>
          <div className="data-table people-table" role="table">
            <div className="table-head" role="row"><span role="columnheader">Person</span><span role="columnheader">Mailbox</span><span role="columnheader">Role</span><span role="columnheader">Status</span><span role="columnheader" className="cell-right">Actions</span></div>
            {data.members.map((member) => {
              const assignedMailbox = data.mailboxes.find((box) => box.assigned_user_id === member.user_id)
              const availableMailboxes = data.mailboxes.filter((box) => box.status === "active" && (!box.assigned_user_id || box.assigned_user_id === member.user_id))
              return (
                <div className="table-group" key={member.id}>
                  <div className="table-row" role="row">
                    <span className="cell-person" data-label="Person"><span className="user-avatar small-avatar">{member.full_name.slice(0, 1).toUpperCase()}</span><span className="cell-primary">{member.full_name}<small>{member.personal_email}</small></span></span>
                    <span data-label="Mailbox">{assignedMailbox?.email ?? "—"}</span>
                    <span data-label="Role"><span className="role-chip">{member.role}</span></span>
                    <span data-label="Status"><span className={`state-pill ${member.status}`}>{member.status}</span></span>
                    <span className="row-actions cell-right" data-label="Actions">
                      <button type="button" className="link-action" disabled={busy} onClick={() => manageMember(member.id, "reset")}>Reset access</button>
                      {member.status === "active" ? (
                        <button type="button" className="link-action danger" disabled={busy || member.user_id === identity.userId} onClick={() => manageMember(member.id, "suspend")}>Suspend</button>
                      ) : (
                        <button type="button" className="link-action" disabled={busy} onClick={() => manageMember(member.id, "restore")}>Restore</button>
                      )}
                    </span>
                  </div>
                  <details className="table-details">
                    <summary>Edit profile and mailbox</summary>
                    <form className="form-row" onSubmit={(event) => updateMember(event, member.id)}>
                      <label className="field">Full name<input name="fullName" defaultValue={member.full_name} minLength={2} maxLength={120} required /></label>
                      <label className="field">Personal email<input name="personalEmail" type="email" defaultValue={member.personal_email} required /></label>
                      <label className="field">Role<select name="role" defaultValue={member.role}><option value="user">User</option><option value="admin">Admin</option></select></label>
                      <label className="field">Assigned mailbox<select name="mailboxId" defaultValue={assignedMailbox?.id ?? ""}><option value="">No mailbox</option>{availableMailboxes.map((box) => <option key={box.id} value={box.id}>{box.email}</option>)}</select></label>
                      <button type="submit" className="btn btn-secondary" disabled={busy}>{busy ? "Saving…" : "Save member"}</button>
                    </form>
                  </details>
                </div>
              )
            })}
            {!data.members.length && <p className="empty-row">No people have been invited yet.</p>}
          </div>
        </section>
      )}

      {data && section === "Activity" && (
        <section className="panel">
          <div className="panel-head"><div><h2>Administrative activity</h2><p>Only operational metadata is recorded. Message content is never exposed here.</p></div></div>
          <div className="activity-list">
            {data.activity.map((item) => (
              <div className="activity-row" key={item.id}>
                <span className="activity-mark" aria-hidden="true" />
                <div><strong>{item.action.replaceAll(".", " ")}</strong><small>{item.resource_type}</small></div>
                <span className="activity-time"><LocalTime value={item.created_at} /></span>
              </div>
            ))}
            {!data.activity.length && <p className="empty-row">No events recorded yet.</p>}
          </div>
        </section>
      )}

      {data && section === "Settings" && (
        <section className="panel settings-panel">
          <div className="panel-head"><div><h2>Organization profile</h2><p>The name shown to every member of this organization.</p></div></div>
          <form className="form-row form-row-inset" onSubmit={(event) => submit(event, "/api/admin/settings")}>
            <label className="field">Organization name<input name="name" defaultValue={identity.organizationName} minLength={2} maxLength={120} required /></label>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
          </form>
          <div className="settings-status">
            <span className={`state-dot ${identity.resendWebhookConfigured ? "verified" : ""}`} aria-hidden="true" />
            Inbound delivery: {identity.resendWebhookConfigured ? "webhook secret configured" : "webhook setup required"}
          </div>
          <p className="settings-privacy">Administrators see activity metadata only. Message bodies, attachments and drafts remain private to their mailbox owners.</p>
        </section>
      )}
    </AdminLayout>
  )
}

function Overview({ data, identity, onNavigate }: { data: AdminOverview; identity: AdminIdentity; onNavigate: (section: AdminSection) => void }) {
  const attention = getAdminAttention({
    domains: data.domains,
    mailboxes: data.mailboxes,
    members: data.members,
    inboundConfigured: identity.resendWebhookConfigured,
  })
  const activeMembers = data.members.filter((member) => member.status === "active").length
  const assignedMailboxes = data.mailboxes.filter((box) => box.assigned_user_id).length

  return (
    <>
      <section className="panel attention-panel">
        <div className="panel-head">
          <div><h2>Requires attention</h2><p>Conditions that need an administrative decision.</p></div>
          <span className="count-chip">{attention.length}</span>
        </div>
        {attention.length ? (
          <div className="attention-list">
            {attention.map((item) => (
              <div className="attention-row" key={item.id}>
                <CircleAlert aria-hidden="true" />
                <div><strong>{item.title}</strong><span>{item.detail}</span></div>
                <button type="button" className="link-action" onClick={() => onNavigate(item.section as AdminSection)}>Open {item.section.toLowerCase()}</button>
              </div>
            ))}
          </div>
        ) : (
          <div className="all-clear"><CheckCircle2 aria-hidden="true" /> No action required — the organization is operating normally.</div>
        )}
      </section>

      <div className="stat-strip" role="group" aria-label="Organization metrics">
        <div className="stat"><span>PEOPLE</span><strong>{data.members.length}</strong><small>{activeMembers} active</small></div>
        <div className="stat"><span>MAILBOXES</span><strong>{data.mailboxes.length}</strong><small>{assignedMailboxes} assigned</small></div>
        <div className="stat"><span>RECEIVED</span><strong>{data.incomingCount}</strong><small>all time</small></div>
        <div className="stat"><span>SENT</span><strong>{data.outgoingCount}</strong><small>all time</small></div>
      </div>

      <div className="overview-grid">
        <section className="panel">
          <div className="panel-head"><div><h2>Domain health</h2><p>Verification state of connected domains.</p></div><button type="button" className="link-action" onClick={() => onNavigate("Domains")}>Manage</button></div>
          {data.domains.length ? data.domains.slice(0, 5).map((domain) => (
            <div className="compact-row" key={domain.id}>
              <span className={`state-dot ${domain.status}`} aria-hidden="true" />
              <strong>{domain.domain}</strong>
              <span className={`state-pill ${domain.status}`}>{domain.status}</span>
            </div>
          )) : <p className="empty-row">No domains connected yet. <button type="button" className="link-action" onClick={() => onNavigate("Domains")}>Add a domain</button></p>}
        </section>
        <section className="panel">
          <div className="panel-head"><div><h2>Recent activity</h2><p>Latest administrative events.</p></div><button type="button" className="link-action" onClick={() => onNavigate("Activity")}>View all</button></div>
          {data.activity.length ? data.activity.slice(0, 5).map((item) => (
            <div className="activity-row" key={item.id}>
              <span className="activity-mark" aria-hidden="true" />
              <div><strong>{item.action.replaceAll(".", " ")}</strong><small>{item.resource_type}</small></div>
              <span className="activity-time"><LocalTime value={item.created_at} /></span>
            </div>
          )) : <p className="empty-row">Actions will appear here.</p>}
        </section>
      </div>
    </>
  )
}

"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"
import { AdminLayout } from "./admin-layout"
import { LocalTime } from "@/components/shared/local-time"

export type AdminIdentity = { userId: string; organizationId: string; fullName: string; email: string; organizationName: string; resendWebhookConfigured: boolean }
export type AdminOverview = {
  members: Array<{ id: string; user_id: string; full_name: string; personal_email: string; role: string; status: string; created_at: string }>
  mailboxes: Array<{ id: string; email: string; display_name: string; status: string; assigned_user_id: string | null; organization_domains?: { domain: string } | null }>
  domains: Array<{ id: string; domain: string; status: string; spf_status: string; dkim_status: string; mx_status: string; dns_records: Array<{ name?: string; record?: string; type?: string; value?: string; ttl?: string | number; status?: string }> }>
  incomingCount: number; outgoingCount: number
  activity: Array<{ id: string; action: string; resource_type: string; created_at: string; metadata: Record<string, string> }>
}

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "Could not load workspace data.")
  return data as AdminOverview
}

export function AdminWorkspace({ identity, demoMode = false, demoData }: { identity: AdminIdentity; demoMode?: boolean; demoData?: AdminOverview }) {
  const router = useRouter()
  const { data, error, isLoading, mutate } = useSWR<AdminOverview>(demoMode ? null : "/api/admin/overview", fetcher, {
    fallbackData: demoMode ? demoData : undefined,
    revalidateOnFocus: !demoMode,
    revalidateOnReconnect: !demoMode,
  })
  const [section, setSection] = useState("Overview")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>, endpoint: string, refresh = true) {
    event.preventDefault()
    if (demoMode) { setNotice("Presentation preview is read-only. No changes were saved."); return }
    const formElement = event.currentTarget
    setBusy(true)
    setNotice("")
    const form = new FormData(formElement)
    const payload = Object.fromEntries(form.entries())
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Request failed.")
      setNotice("Saved successfully.")
      formElement.reset()
      if (refresh) await mutate()
      if (endpoint.endsWith("/settings")) router.refresh()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Request failed.")
    } finally {
      setBusy(false)
    }
  }

  async function verifyDomain(id: string) {
    if (demoMode) { setNotice("Presentation preview is read-only. No DNS check was sent."); return }
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch(`/api/admin/domains/${id}/verify`, { method: "POST" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Verification check failed.")
      setNotice("DNS status refreshed from Resend.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Verification check failed.")
    } finally { setBusy(false) }
  }

  async function signOut() {
    if (demoMode) return
    await fetch("/auth/signout", { method: "POST" })
    router.refresh()
  }

  async function manageMember(id: string, action: "suspend" | "restore" | "reset") {
    if (demoMode) { setNotice("Presentation preview is read-only. No member changes were made."); return }
    setBusy(true)
    setNotice("")
    try {
      const response = await fetch(`/api/admin/members/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Member action failed.")
      setNotice(action === "reset" ? "A secure reset link was sent to the personal email address." : "Member access updated.")
      await mutate()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Member action failed.")
    } finally { setBusy(false) }
  }

  return (
    <AdminLayout identity={identity} section={section} demoMode={demoMode} onSectionChange={setSection} onSignOut={signOut}>
          <div className="platform-heading">
            <div><p className="eyebrow">ADMINISTRATION</p><h1>{section}</h1><p className="muted">Manage membership, domains, and mailbox provisioning. Message content is not shown in this dashboard.</p></div>
            <span className="secure-label"><span className={`status-indicator ${demoMode ? "demo-status" : ""}`} />{demoMode ? "Presentation preview" : "Workspace"}</span>
          </div>
          {notice && <p className="inline-notice" role="status">{notice}</p>}
          {error && <p className="inline-error" role="alert">{error.message}</p>}
          {isLoading && <p className="muted">Loading organization data…</p>}
          {!isLoading && data && section === "Overview" && <>
            <div className="metric-grid">
              <article className="metric-card"><span>PEOPLE</span><strong>{data.members.length}</strong><small>Provisioned accounts</small></article>
              <article className="metric-card"><span>MAILBOXES</span><strong>{data.mailboxes.length}</strong><small>{data.mailboxes.filter((box) => box.assigned_user_id).length} assigned</small></article>
              <article className="metric-card"><span>INBOUND</span><strong>{data.incomingCount}</strong><small>Messages received</small></article>
              <article className="metric-card"><span>OUTBOUND</span><strong>{data.outgoingCount}</strong><small>Messages sent</small></article>
            </div>
            <div className="admin-grid">
              <section className="admin-card"><div className="card-title-row"><div><h2>Domain health</h2><p>Verification state reported by Resend</p></div><button className="text-action" onClick={() => setSection("Domains")}>Manage</button></div>
                {data.domains.length ? data.domains.slice(0, 4).map((domain) => <div className="list-row" key={domain.id}><span className={`state-dot ${domain.status}`} /> <strong>{domain.domain}</strong><span className="status-text">{domain.status}</span></div>) : <div className="empty-row">No domains connected yet.</div>}
              </section>
              <section className="admin-card"><div className="card-title-row"><div><h2>Recent activity</h2><p>Administrative events only</p></div><button className="text-action" onClick={() => setSection("Activity")}>View all</button></div>
                {data.activity.slice(0, 5).map((item) => <div className="activity-row" key={item.id}><span className="activity-mark" /><div><strong>{item.action.replaceAll(".", " ")}</strong><small><LocalTime value={item.created_at} /></small></div></div>)}
                {!data.activity.length && <div className="empty-row">Actions will appear here.</div>}
              </section>
            </div>
          </>}
          {!isLoading && data && section === "Domains" && <div className="admin-stack">
            <section className="admin-card"><div className="card-title-row"><div><h2>Add organization domain</h2><p>Resend returns the DNS records; verification is never simulated.</p></div></div><form className="inline-form" onSubmit={(event) => submit(event, "/api/admin/domains")}><fieldset className="demo-fieldset" disabled={demoMode}><label>Domain name<input name="domain" placeholder="company.com" required autoComplete="url" /></label><button className="primary-action" disabled={busy}>{busy ? "Working…" : "Add domain"}</button></fieldset></form></section>
            {data.domains.map((domain) => <section className="admin-card" key={domain.id}><div className="card-title-row"><div><h2>{domain.domain}</h2><p className="domain-states">Overall <b>{domain.status}</b> · SPF <b>{domain.spf_status}</b> · DKIM <b>{domain.dkim_status}</b> · MX <b>{domain.mx_status}</b></p></div><button className="secondary-action" disabled={busy || demoMode} onClick={() => verifyDomain(domain.id)}>Refresh DNS status</button></div>
              {(domain.status !== "verified" || domain.mx_status !== "verified") && <p className="domain-readiness" role="status">Inbound email is paused until Resend reports both the domain and MX as verified. The receiver returns a retryable 503 while either status is pending or failed.</p>}
              {domain.dns_records?.length ? <div className="dns-table"><div className="dns-head"><span>Type</span><span>Name</span><span>Value</span><span>Status</span></div>{domain.dns_records.map((record, index) => <div className="dns-row" key={`${record.type}-${record.name}-${index}`}><span>{record.type || "DNS"}</span><span>{record.name || "@"}</span><code>{record.value || record.record || "—"}</code><span>{record.status || "pending"}</span></div>)}</div> : <p className="empty-row">DNS instructions appear after Resend creates the domain.</p>}
            </section>)}
            {!data.domains.length && <p className="empty-row">Add a domain to begin mailbox provisioning.</p>}
          </div>}
          {!isLoading && data && section === "Email Addresses" && <div className="admin-stack">
            <section className="admin-card"><div className="card-title-row"><div><h2>Create a mailbox</h2><p>Mailboxes can only use a verified organization domain.</p></div></div><form className="inline-form" onSubmit={(event) => submit(event, "/api/admin/mailboxes")}><fieldset className="demo-fieldset" disabled={demoMode}><label>Address<input name="localPart" placeholder="jane.doe" required /></label><label>Display name<input name="displayName" placeholder="Jane Doe" required /></label><label>Verified domain<select name="domainId" required defaultValue=""><option value="" disabled>Select domain</option>{data.domains.filter((domain) => domain.status === "verified").map((domain) => <option key={domain.id} value={domain.id}>{domain.domain}</option>)}</select></label><button className="primary-action" disabled={busy || !data.domains.some((domain) => domain.status === "verified")}>{busy ? "Working…" : "Create mailbox"}</button></fieldset></form></section>
            <section className="admin-card"><h2>Organization mailboxes</h2>{data.mailboxes.map((box) => <div className="list-row" key={box.id}><span className={`state-dot ${box.status}`} /><div className="mailbox-label"><strong>{box.display_name}</strong><small>{box.email}</small></div><span className="status-text">{box.assigned_user_id ? "Assigned" : "Unassigned"}</span></div>)}{!data.mailboxes.length && <div className="empty-row">No mailboxes yet.</div>}</section>
          </div>}
          {!isLoading && data && section === "Users" && <div className="admin-stack">
            <section className="admin-card"><div className="card-title-row"><div><h2>Invite a person</h2><p>Invitation links expire after 72 hours and can only be used once.</p></div></div><form className="inline-form" onSubmit={(event) => submit(event, "/api/admin/invitations")}><fieldset className="demo-fieldset" disabled={demoMode}><label>Full name<input name="fullName" required /></label><label>Personal email<input name="personalEmail" type="email" required /></label><label>Mailbox <span className="field-help">Required for users</span><select name="mailboxId" defaultValue=""><option value="">No mailbox</option>{data.mailboxes.filter((box) => !box.assigned_user_id && box.status === "active").map((box) => <option key={box.id} value={box.id}>{box.email}</option>)}</select></label><label>Role<select name="role" defaultValue="user"><option value="user">User</option><option value="admin">Administrator</option></select></label><button className="primary-action" disabled={busy}>{busy ? "Sending…" : "Send invitation"}</button></fieldset></form></section>
            <section className="admin-card"><h2>Users</h2>{data.members.map((member) => <div className="list-row member-row" key={member.id}><span className="user-avatar small-avatar">{member.full_name.slice(0, 1).toUpperCase()}</span><div className="mailbox-label"><strong>{member.full_name}</strong><small>{member.personal_email}</small></div><span className="role-chip">{member.role}</span><span className="status-text">{member.status}</span><div className="member-actions"><button className="text-action" disabled={busy || demoMode} onClick={() => manageMember(member.id, "reset")}>Reset access</button>{member.status === "active" ? <button className="text-action danger-action" disabled={busy || demoMode || member.user_id === identity.userId} onClick={() => manageMember(member.id, "suspend")}>Suspend</button> : <button className="text-action" disabled={busy || demoMode} onClick={() => manageMember(member.id, "restore")}>Restore</button>}</div></div>)}{!data.members.length && <div className="empty-row">No provisioned users yet.</div>}</section>
          </div>}
          {!isLoading && data && section === "Activity" && <section className="admin-card"><h2>Administrative activity</h2><p className="muted">Email subjects, bodies, and recipients are excluded from this feed.</p>{data.activity.map((item) => <div className="activity-row" key={item.id}><span className="activity-mark" /><div><strong>{item.action.replaceAll(".", " ")}</strong><small>{item.resource_type} · <LocalTime value={item.created_at} /></small></div></div>)}{!data.activity.length && <div className="empty-row">No events recorded yet.</div>}</section>}
          {!isLoading && data && section === "Settings" && <section className="admin-card settings-card"><div className="card-title-row"><div><h2>Organization profile</h2><p>Update the tenant name shown to every member of this organization.</p></div></div><form className="inline-form" onSubmit={(event) => submit(event, "/api/admin/settings")}><fieldset className="demo-fieldset" disabled={demoMode}><label>Organization name<input name="name" defaultValue={identity.organizationName} minLength={2} maxLength={120} required /></label><button className="primary-action" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></fieldset></form><div className="settings-note"><strong>Data access status</strong><span>Admin dashboard responses contain membership, domain, and mailbox metadata only. Message access is restricted by RLS to active standard users assigned to the mailbox.</span></div><div className="settings-note" role="status"><strong>Resend inbound — {identity.resendWebhookConfigured ? "signing secret configured" : "setup required"}</strong><span>{identity.resendWebhookConfigured ? "Register this deployment at /api/webhooks/resend for email.received, email.delivered, and email.bounced events." : "After deployment, register /api/webhooks/resend in Resend and add its generated signing secret as RESEND_WEBHOOK_SECRET."} Inbound mail is persisted only after the Resend domain and MX record are verified.</span></div></section>}
          <footer className="platform-footer">{identity.organizationName} <span>·</span> {demoMode ? "Sample data · no backend changes" : "Private email workspace"}</footer>
    </AdminLayout>
  )
}

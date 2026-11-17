"use client"

import { useState } from "react"
import { AdminWorkspace, type AdminIdentity, type AdminOverview } from "@/components/admin/admin-workspace"
import { UserInbox, type Attachment, type Email, type Folder, type InboxIdentity, type Mailbox } from "@/components/mail/user-inbox"

const adminIdentity: AdminIdentity = {
  userId: "preview-admin",
  organizationId: "preview-org",
  fullName: "Sam Rivera",
  email: "sam@northstar.example",
  organizationName: "Northstar Studio",
  resendWebhookConfigured: false,
}

const inboxIdentity: InboxIdentity = {
  userId: "preview-member",
  organizationId: "preview-org",
  fullName: "Sam Rivera",
  email: "sam@northstar.example",
  organizationName: "Northstar Studio",
}

const previewOverview: AdminOverview = {
  members: [
    { id: "member-admin", user_id: "preview-admin", full_name: "Sam Rivera", personal_email: "sam@northstar.example", role: "admin", status: "active", created_at: "2026-11-12T09:00:00.000Z" },
    { id: "member-jordan", user_id: "preview-jordan", full_name: "Jordan Lee", personal_email: "jordan@northstar.example", role: "user", status: "active", created_at: "2026-11-10T14:30:00.000Z" },
    { id: "member-morgan", user_id: "preview-morgan", full_name: "Morgan Chen", personal_email: "morgan@northstar.example", role: "user", status: "invited", created_at: "2026-11-11T16:10:00.000Z" },
  ],
  mailboxes: [
    { id: "mailbox-sam", email: "sam@northstar.example", display_name: "Sam Rivera", status: "active", assigned_user_id: "preview-member", organization_domains: { domain: "northstar.example" } },
    { id: "mailbox-team", email: "hello@northstar.example", display_name: "Northstar Team", status: "active", assigned_user_id: null, organization_domains: { domain: "northstar.example" } },
  ],
  domains: [
    {
      id: "domain-northstar",
      domain: "northstar.example",
      status: "verified",
      spf_status: "verified",
      dkim_status: "verified",
      mx_status: "verified",
      dns_records: [
        { type: "MX", name: "inbound", value: "inbound-smtp.us-east-1.amazonaws.com", ttl: 3600, status: "verified" },
        { type: "TXT", name: "resend._domainkey", value: "p=preview-sample-key", ttl: 3600, status: "verified" },
      ],
    },
  ],
  incomingCount: 18,
  outgoingCount: 12,
  activity: [
    { id: "activity-1", action: "domain.verified", resource_type: "domain", created_at: "2026-11-12T08:20:00.000Z", metadata: {} },
    { id: "activity-2", action: "mailbox.created", resource_type: "mailbox", created_at: "2026-11-11T16:10:00.000Z", metadata: {} },
    { id: "activity-3", action: "member.invited", resource_type: "member", created_at: "2026-11-10T14:30:00.000Z", metadata: {} },
  ],
}

const previewMailbox: Mailbox = {
  id: "mailbox-sam",
  email: "sam@northstar.example",
  display_name: "Sam Rivera",
  status: "active",
}

const previewFolders: Folder[] = [
  { id: "folder-inbox", name: "Inbox", kind: "inbox" },
  { id: "folder-starred", name: "Starred", kind: "starred" },
  { id: "folder-sent", name: "Sent", kind: "sent" },
  { id: "folder-drafts", name: "Drafts", kind: "drafts" },
  { id: "folder-archive", name: "Archive", kind: "archive" },
  { id: "folder-spam", name: "Spam", kind: "spam" },
  { id: "folder-trash", name: "Trash", kind: "trash" },
]

const previewEmails: Email[] = [
  {
    id: "preview-email-1",
    sender_email: "morgan@northstar.example",
    recipients: ["sam@northstar.example"],
    subject: "Q4 launch brief",
    body_text: "Hi Sam,\n\nThe launch brief is ready for your review. I attached the latest timeline and the customer announcement draft. Let me know if you would like any changes before Friday.\n\nThanks,\nMorgan",
    body_html: "",
    direction: "incoming",
    status: "received",
    is_read: false,
    is_starred: true,
    created_at: "2026-11-12T09:20:00.000Z",
    thread_id: "preview-thread-1",
  },
  {
    id: "preview-email-2",
    sender_email: "jordan@northstar.example",
    recipients: ["sam@northstar.example"],
    subject: "Tomorrow's planning session",
    body_text: "Hi Sam,\n\nI shared the agenda for tomorrow's planning session. We will review milestones, owners, and the rollout calendar.\n\nJordan",
    body_html: "",
    direction: "incoming",
    status: "received",
    is_read: true,
    is_starred: false,
    created_at: "2026-11-11T15:45:00.000Z",
    thread_id: "preview-thread-2",
  },
  {
    id: "preview-email-3",
    sender_email: "sam@northstar.example",
    recipients: ["jordan@northstar.example"],
    subject: "Re: Annual planning",
    body_text: "Thanks Jordan — I reviewed the outline and added a few notes to the milestones.\n\nSam",
    body_html: "",
    direction: "outgoing",
    status: "sent",
    is_read: true,
    is_starred: false,
    created_at: "2026-11-10T13:10:00.000Z",
    thread_id: "preview-thread-3",
  },
  {
    id: "preview-email-4",
    sender_email: "sam@northstar.example",
    recipients: ["morgan@northstar.example"],
    subject: "Customer announcement draft",
    body_text: "Draft: We are excited to share what's next for Northstar Studio...",
    body_html: "",
    direction: "outgoing",
    status: "draft",
    is_read: true,
    is_starred: false,
    created_at: "2026-11-12T08:40:00.000Z",
    thread_id: null,
  },
]

const previewAttachments: Attachment[] = [
  { id: "preview-attachment-1", file_name: "launch-timeline.pdf", content_type: "application/pdf", size_bytes: 482304 },
  { id: "preview-attachment-2", file_name: "announcement-draft.docx", content_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size_bytes: 91648 },
]

export function PresentationPreview() {
  const [view, setView] = useState<"admin" | "inbox">("admin")

  return (
    <div className="presentation-shell">
      <header className="presentation-toolbar">
        <div className="presentation-title">
          <span className="brand-mark" aria-hidden="true">M</span>
          <div><p className="eyebrow">PRESENTATION MODE</p><strong>Mailroom workspace</strong></div>
        </div>
        <nav className="presentation-switcher" aria-label="Choose interface preview">
          <button type="button" aria-pressed={view === "admin"} onClick={() => setView("admin")}>Admin console</button>
          <button type="button" aria-pressed={view === "inbox"} onClick={() => setView("inbox")}>Member inbox</button>
        </nav>
        <span className="presentation-badge">Sample data · read-only</span>
      </header>
      {view === "admin" ? (
        <AdminWorkspace identity={adminIdentity} demoMode demoData={previewOverview} />
      ) : (
        <UserInbox identity={inboxIdentity} mailbox={previewMailbox} demoMode demoFolders={previewFolders} demoEmails={previewEmails} demoAttachments={previewAttachments} />
      )}
    </div>
  )
}

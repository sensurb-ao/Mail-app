export type InboxIdentity = {
  userId: string
  organizationId: string
  fullName: string
  email: string
  organizationName: string
  role: "admin" | "user"
  avatarUrl?: string | null
}

export type Mailbox = {
  id: string
  email: string
  display_name: string
  status: string
  signature_html?: string | null
  signature_text?: string | null
}

export type Folder = { id: string; name: string; kind: string }
export type Email = {
  id: string
  sender_email: string
  recipients: string[]
  subject: string
  body_text: string
  body_html: string
  direction: string
  status: string
  is_read: boolean
  is_starred: boolean
  created_at: string
  thread_id: string | null
  deleted_at?: string | null
  folder_kind?: string
}
export type Attachment = { id: string; file_name: string; content_type: string; size_bytes: number }
export type Composer = { to?: string; subject?: string; text?: string; threadId?: string; emailId?: string }

export type MailSettings = {
  fullName: string
  email: string
  mailboxEmail: string
  displayName: string
  signatureHtml: string
  signatureText: string
  avatarUrl: string | null
  organizationName: string
}

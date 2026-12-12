export type InboxIdentity = { userId: string; organizationId: string; fullName: string; email: string; organizationName: string; role: "admin" | "user" }
export type Mailbox = { id: string; email: string; display_name: string; status: string }
export type Folder = { id: string; name: string; kind: string }
export type Email = { id: string; sender_email: string; recipients: string[]; subject: string; body_text: string; body_html: string; direction: string; status: string; is_read: boolean; is_starred: boolean; created_at: string; thread_id: string | null; folder_kind?: string }
export type Attachment = { id: string; file_name: string; content_type: string; size_bytes: number }
export type Composer = { to?: string; subject?: string; text?: string; threadId?: string; emailId?: string }

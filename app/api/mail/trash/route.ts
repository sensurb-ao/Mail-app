import { NextResponse } from "next/server"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { emptyTrash, purgeExpiredTrash } from "@/lib/mail-trash"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Permanently empties the trash of the current mailbox. */
export async function DELETE() {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })

  const admin = createAdminClient()
  await purgeExpiredTrash(admin, context.mailbox.id, context.organizationId)
  const deleted = await emptyTrash(admin, context.mailbox.id, context.organizationId)
  return NextResponse.json({ ok: true, deleted })
}

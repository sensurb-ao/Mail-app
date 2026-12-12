import { NextResponse } from "next/server"
import { Resend } from "resend"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { syncReceivedMailbox } from "@/lib/inbound-mail"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST() {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "A receção de correio não está configurada." }, { status: 503 })

  const admin = createAdminClient()
  const resend = new Resend(process.env.RESEND_API_KEY)
  const result = await syncReceivedMailbox(admin, resend, {
    id: context.mailbox.id,
    organization_id: context.organizationId,
    email: context.mailbox.email,
  })
  if (!result.ok) return NextResponse.json({ error: result.error, imported: result.imported ?? 0 }, { status: result.status })

  return NextResponse.json({
    ok: true,
    imported: result.imported,
    matched: result.matched,
    hasMore: result.hasMore,
    syncedAt: new Date().toISOString(),
  }, { headers: { "Cache-Control": "no-store" } })
}

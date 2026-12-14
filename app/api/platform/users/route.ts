import { NextResponse } from "next/server"
import { getPlatformAdminContext } from "@/lib/server-auth"
import { loadPlatformUsersPayload } from "@/lib/platform-users-server"

export async function GET() {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })

  try {
    const payload = await loadPlatformUsersPayload(context.user.id)
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } })
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Não foi possível carregar os utilizadores da plataforma."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

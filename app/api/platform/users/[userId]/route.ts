import { NextResponse } from "next/server"
import { getPlatformAdminContext } from "@/lib/server-auth"
import { deleteUserAccountCompletely } from "@/lib/account-deletion"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function DELETE(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })

  const { userId } = await params
  if (!UUID_RE.test(userId)) {
    return NextResponse.json({ error: "Identificador de utilizador inválido." }, { status: 400 })
  }

  if (userId === context.user.id) {
    return NextResponse.json({ error: "Não pode remover a sua própria conta com sessão iniciada." }, { status: 409 })
  }

  const result = await deleteUserAccountCompletely(userId)
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 500 })
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
}

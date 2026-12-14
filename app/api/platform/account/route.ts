import { NextResponse } from "next/server"
import { getPlatformAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { loadCurrentPlatformAdmin } from "@/lib/platform-users-server"

export async function GET() {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })

  try {
    const account = await loadCurrentPlatformAdmin(context.user)
    return NextResponse.json({ account }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar os dados da sua conta." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const context = await getPlatformAdminContext()
  if (!context.ok) return NextResponse.json({ error: context.error }, { status: context.status })

  const body = await request.json().catch(() => null)
  const fullName = typeof body?.fullName === "string" ? body.fullName.trim().replace(/\s+/g, " ") : ""
  if (fullName.length < 2 || fullName.length > 120) {
    return NextResponse.json({ error: "O nome completo deve ter entre 2 e 120 caracteres." }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: authData, error: loadError } = await admin.auth.admin.getUserById(context.user.id)
  if (loadError || !authData.user) {
    return NextResponse.json({ error: "Não foi possível carregar o perfil da conta." }, { status: 500 })
  }

  const { data: updated, error: updateError } = await admin.auth.admin.updateUserById(context.user.id, {
    user_metadata: {
      ...(authData.user.user_metadata ?? {}),
      full_name: fullName,
    },
  })
  if (updateError || !updated.user) {
    return NextResponse.json({ error: "Não foi possível actualizar o nome da conta." }, { status: 500 })
  }

  await admin
    .from("organization_members")
    .update({ full_name: fullName })
    .eq("user_id", context.user.id)

  const account = await loadCurrentPlatformAdmin(updated.user)
  return NextResponse.json({ ok: true, account }, { headers: { "Cache-Control": "no-store" } })
}

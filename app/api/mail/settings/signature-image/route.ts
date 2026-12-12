import { NextResponse } from "next/server"
import { storeSignatureImage } from "@/lib/profile-avatars"
import { getUserMailboxContext } from "@/lib/server-auth"

export async function POST(request: Request) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })

  const form = await request.formData().catch(() => null)
  const file = form?.get("image")
  if (!(file instanceof File) || file.size <= 0) {
    return NextResponse.json({ error: "Seleccione uma imagem para a assinatura." }, { status: 400 })
  }

  try {
    const stored = await storeSignatureImage(file, context.organizationId, context.user.id)
    return NextResponse.json({ ok: true, url: stored.url })
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "Não foi possível carregar a imagem." }, { status: 400 })
  }
}

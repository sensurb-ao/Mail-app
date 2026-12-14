import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

function safeNextPath(next: string | null, origin: string) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\r\n]/.test(next)) {
    return "/"
  }
  try {
    const resolved = new URL(next, origin)
    return resolved.origin === origin ? `${resolved.pathname}${resolved.search}${resolved.hash}` : "/"
  } catch {
    return "/"
  }
}

export async function POST(request: Request) {
  const supabase = await createClient()
  await supabase.auth.signOut()
  const url = new URL(request.url)
  const destination = safeNextPath(url.searchParams.get("next"), url.origin)
  return NextResponse.redirect(new URL(destination, url.origin), { status: 303 })
}

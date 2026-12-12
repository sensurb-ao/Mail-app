function read(name: string) {
  const value = process.env[name]?.trim()
  return value || ""
}

/** Public Supabase values safe for the browser. Required in production builds and Worker vars. */
export function getSupabasePublicEnv() {
  const url = read("NEXT_PUBLIC_SUPABASE_URL") || read("SUPABASE_URL")
  const key = read("NEXT_PUBLIC_SUPABASE_ANON_KEY") || read("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")

  if (!url || !key) {
    throw new Error(
      "Supabase não está configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no build e no Worker (wrangler vars).",
    )
  }

  return { url, key }
}

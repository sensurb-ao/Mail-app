/**
 * Public production defaults for the browser bundle.
 * NEXT_PUBLIC_* must resolve at build time; Cloudflare Workers Builds often
 * omit dashboard env vars, so these keep the client bootable.
 * Secrets must NEVER live here.
 */
export const PUBLIC_SUPABASE_URL = "https://jtnjropejluwhnnqzzkn.supabase.co"
export const PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_l4lVrpD9EIRrlngWAiE7Xw_xFWoRFpX"
export const PUBLIC_APP_URL = "https://email.pinpoint.co.ao"

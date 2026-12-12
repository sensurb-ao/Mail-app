const PRODUCTION_APP_URL = "https://email.pinpoint.co.ao"

function trimOrigin(value: string) {
  return value.replace(/\/$/, "")
}

export function isProductionRuntime() {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.CF_PAGES === "1" ||
    process.env.NEXT_PUBLIC_APP_ENV === "production"
  )
}

/** Public origin used in invite / recovery links. Production always prefers email.pinpoint.co.ao. */
export function getPublicAppUrl(request?: Request) {
  const configured = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL
  if (configured?.trim()) return trimOrigin(configured.trim())
  if (isProductionRuntime()) return PRODUCTION_APP_URL
  if (request) return new URL(request.url).origin
  return "http://localhost:3000"
}

export function absoluteAppUrl(pathname: string, request?: Request) {
  const base = getPublicAppUrl(request)
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`
  return new URL(path, `${base}/`).toString()
}

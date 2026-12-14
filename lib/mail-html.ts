const MAX_BODY = 100_000

export function stripHtml(value: string) {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

type SanitizeOptions = { signature?: boolean }

const SIZE_WIDTHS: Record<string, number> = { sm: 72, md: 120, lg: 180, xl: 520 }
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i

function decodeBasicEntities(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ""
    })
    .replace(/&#(\d+);?/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ""
    })
    .replace(/&colon;/gi, ":")
    .replace(/&tab;/gi, "\t")
    .replace(/&newline;/gi, "\n")
}

function isSafeLinkUrl(raw: string) {
  const normalized = decodeBasicEntities(raw).replace(/[\u0000-\u0020]+/g, "")
  if (!normalized) return false
  if (normalized.startsWith("#")) return true
  return /^(?:https?:\/\/|mailto:|tel:)/i.test(normalized)
}

function isSafeImageUrl(raw: string) {
  const trimmed = decodeBasicEntities(raw).trim()
  const compact = trimmed.replace(/[\u0000-\u001f]+/g, "")
  if (/^https?:\/\//i.test(compact)) return true
  return SAFE_DATA_IMAGE_RE.test(compact)
}

function stripDangerousStyle(style: string) {
  const decoded = decodeBasicEntities(style)
  if (/expression\s*\(|javascript:|vbscript:|@import|behavior\s*:|-moz-binding|url\s*\(/i.test(decoded)) {
    return ""
  }
  return style
}

export function sanitizeMailHtml(value: string, options: SanitizeOptions = {}) {
  if (!value.trim()) return ""

  let html = value
    // Remove dangerous paired elements and their contents.
    .replace(/<(script|style|svg|math|iframe|object|embed|applet|noscript|template|head|title)\b[\s\S]*?<\/\1>/gi, "")
    // Remove unclosed or standalone dangerous elements.
    .replace(/<\/?(?:script|style|svg|math|iframe|object|embed|applet|noscript|template|head|title|form|input|button|textarea|select|option|meta|link|base|audio|video|source|marquee)\b[^>]*>/gi, "")
    // Strip srcdoc / formaction / xlink:href attributes.
    .replace(/[\s/]+(?:srcdoc|formaction|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")

  // Sanitize inline style attributes before stripping protocol tokens so url()/javascript: styles are removed entirely.
  html = html.replace(/\sstyle\s*=\s*(["'])([\s\S]*?)\1/gi, (_match, quote: string, styleValue: string) => {
    const cleaned = stripDangerousStyle(styleValue)
    return cleaned ? ` style=${quote}${cleaned}${quote}` : ""
  })

  // Iteratively strip inline event handlers (handles nested/obfuscated forms).
  let prev = ""
  while (prev !== html) {
    prev = html
    html = html
      .replace(/[\s/]+on[a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|`[^`]*`|[^\s>]+)/gi, "")
      .replace(/javascript\s*:/gi, "")
      .replace(/vbscript\s*:/gi, "")
  }

  // Sanitize anchor tags: enforce safe URL schemes and safe target/rel.
  html = html.replace(/<a\b([^>]*)>/gi, (_match, attrs: string) => {
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    const rawHref = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "").trim()
    if (!rawHref || !isSafeLinkUrl(rawHref)) {
      return "<a>"
    }
    const safeHref = rawHref.replace(/"/g, "&quot;")
    return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">`
  })

  // Sanitize image tags: restrict protocols (no SVG data URIs) and normalize sizing.
  html = html.replace(/<img\b([^>]*)>/gi, (_match, attrs: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    const src = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? "").trim()
    if (!isSafeImageUrl(src)) return ""
    const size = attrs.match(/\bdata-size\s*=\s*(['"])(sm|md|lg|xl)\1/i)?.[2] || "md"
    const baseWidth = SIZE_WIDTHS[size] ?? 120
    const widthAttr = attrs.match(/\b(?:width|data-width)\s*=\s*(['"])(\d+)\1/i)?.[2]
    const finalWidth = widthAttr ? Math.min(640, Math.max(48, Number(widthAttr))) : baseWidth
    const safeSrc = src.replace(/"/g, "&quot;")
    // Signature images are cards/banners: they occupy their own line and the
    // text starts below them. The marker survives re-sanitization on send.
    const signatureLayout = options.signature || /\bdata-signature\b/i.test(attrs)
    const layout = signatureLayout
      ? "display:block;margin:0 0 8px;"
      : "display:inline-block;vertical-align:middle;"
    const marker = signatureLayout ? ' data-signature="1"' : ""
    return `<img src="${safeSrc}" alt=""${marker} data-size="${size}" width="${finalWidth}" style="width:${finalWidth}px;max-width:100%;height:auto;border:0;${layout}" />`
  })

  return html.trim()
}

export function normalizeMailBody(textValue: unknown, htmlValue: unknown, options: { allowEmpty?: boolean } = {}) {
  const rawText = typeof textValue === "string" ? textValue : ""
  const rawHtml = typeof htmlValue === "string" ? htmlValue : ""
  const html = sanitizeMailHtml(rawHtml)
  const text = (rawText.trim() || stripHtml(html)).slice(0, MAX_BODY)
  if (!text.trim() && !options.allowEmpty) return { ok: false as const, error: "Escreva o conteúdo da mensagem." }
  if (html.length > MAX_BODY || text.length > MAX_BODY) return { ok: false as const, error: "A mensagem é demasiado longa." }
  return { ok: true as const, text, html: html || undefined }
}

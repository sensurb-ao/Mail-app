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

export function sanitizeMailHtml(value: string) {
  if (!value.trim()) return ""
  return value
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<\/?(?:iframe|object|embed|form|input|button|textarea|select|meta|link)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/<img\b([^>]*)>/gi, (_match, attrs: string) => {
      const src = attrs.match(/\bsrc\s*=\s*(['"])(.*?)\1/i)?.[2] || ""
      if (!/^(https?:\/\/|data:image\/)/i.test(src)) return ""
      const size = attrs.match(/\bdata-size\s*=\s*(['"])(sm|md|lg)\1/i)?.[2] || "md"
      const width = size === "sm" ? 72 : size === "lg" ? 180 : 120
      const widthAttr = attrs.match(/\b(?:width|data-width)\s*=\s*(['"])(\d+)\1/i)?.[2]
      const finalWidth = widthAttr ? Math.min(240, Math.max(48, Number(widthAttr))) : width
      const safeSrc = src.replace(/"/g, "&quot;")
      return `<img src="${safeSrc}" alt="" data-size="${size}" width="${finalWidth}" style="width:${finalWidth}px;max-width:${finalWidth}px;height:auto;border:0;display:inline-block;vertical-align:middle;" />`
    })
    .trim()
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

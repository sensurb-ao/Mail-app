import { describe, expect, it } from "vitest"
import { sanitizeMailHtml } from "./mail-html"

const IMG = '<img src="https://example.com/logo.png" data-size="lg" style="width:180px" />'

describe("sanitizeMailHtml", () => {
  it("keeps body images inline so text can flow beside them", () => {
    const html = sanitizeMailHtml(`<p>Olá ${IMG} mundo</p>`)
    expect(html).toContain("display:inline-block")
    expect(html).not.toContain("data-signature")
  })

  it("renders signature images as blocks so text starts below the logo", () => {
    const html = sanitizeMailHtml(`<div>${IMG}</div><div>Nome<br>Cargo</div>`, { signature: true })
    expect(html).toContain("display:block")
    expect(html).toContain('data-signature="1"')
    expect(html).toContain("margin:0 0 8px")
  })

  it("keeps the block layout when a stored signature is re-sanitized on send", () => {
    const saved = sanitizeMailHtml(`<div>${IMG}</div><div>Nome</div>`, { signature: true })
    const sent = sanitizeMailHtml(`<div><br></div><div class="mail-signature-block">${saved}</div>`)
    expect(sent).toContain("display:block")
    expect(sent).toContain('data-signature="1"')
  })
})

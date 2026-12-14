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

  it("strips svg, script, event handlers, svg data uris, and javascript links", () => {
    const hostile = [
      '<svg onload="alert(1)"><animate onbegin="alert(2)"></animate></svg>',
      '<img/onerror="alert(3)" src="data:image/svg+xml;base64,PHN2Zy8+">',
      '<a href="&#106;avascript:alert(4)">Click</a>',
      '<a href="javajavascript:script:alert(5)">Nested</a>',
      '<a href="https://pinpoint.co.ao">Safe</a>',
      '<p style="background:url(javascript:alert(6))">Styled</p>',
    ].join("")

    const cleaned = sanitizeMailHtml(hostile)
    expect(cleaned).not.toContain("<svg")
    expect(cleaned).not.toContain("onerror")
    expect(cleaned).not.toContain("javascript:")
    expect(cleaned).not.toContain("data:image/svg")
    expect(cleaned).not.toContain("alert(")
    expect(cleaned).toContain('<a href="https://pinpoint.co.ao" target="_blank" rel="noopener noreferrer">Safe</a>')
  })
})

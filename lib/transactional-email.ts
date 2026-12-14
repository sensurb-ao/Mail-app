import "server-only"
import { Resend } from "resend"
import { absoluteAppUrl, getPublicAppUrl } from "@/lib/app-url"
import { getPlatformDefaultDomain, normalizeDomain } from "@/lib/platform-settings"

async function sendingDomain() {
  return (await getPlatformDefaultDomain()) ?? normalizeDomain(process.env.RESEND_EMAIL_DOMAIN) ?? "pinpoint.co.ao"
}

/** System mail From: mail@<default domain>. */
export async function getSystemMailFrom() {
  const configured = process.env.RESEND_SYSTEM_FROM?.trim()
  if (configured) return configured
  return `PinPoint Correio <mail@${await sendingDomain()}>`
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function brandedEmailHtml(options: {
  title: string
  greeting: string
  bodyHtml: string
  ctaLabel: string
  ctaUrl: string
  footnote: string
}) {
  const logoUrl = `${getPublicAppUrl()}/brand/pinpoint-horizontal-cor.svg`
  return `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:0;background:#eef3f1;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#0a1f35;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef3f1;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 18px 48px rgba(10,31,53,.10);">
          <tr>
            <td style="padding:28px 32px 18px;border-bottom:1px solid #e4eeea;">
              <img src="${logoUrl}" alt="PinPoint" height="32" style="display:block;height:32px;width:auto;border:0;" />
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px 8px;">
              <p style="margin:0 0 10px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#1f7f5c;">PinPoint Correio</p>
              <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;letter-spacing:-.4px;color:#0a1f35;">${escapeHtml(options.title)}</h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(options.greeting)}</p>
              <div style="margin:0 0 24px;font-size:15px;line-height:1.65;color:#475569;">${options.bodyHtml}</div>
              <a href="${escapeHtml(options.ctaUrl)}" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#0e3447;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;">${escapeHtml(options.ctaLabel)}</a>
              <p style="margin:22px 0 0;font-size:12.5px;line-height:1.6;color:#7b8a92;word-break:break-all;">Ou abra este endereço:<br /><a href="${escapeHtml(options.ctaUrl)}" style="color:#1f7f5c;">${escapeHtml(options.ctaUrl)}</a></p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px 28px;border-top:1px solid #e4eeea;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#7b8a92;">${escapeHtml(options.footnote)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

type InvitePayload = {
  to: string
  fullName: string
  organizationName: string
  inviteToken: string
  mailboxEmail?: string | null
  role: "admin" | "user"
  request?: Request
}

export async function sendInvitationEmail(payload: InvitePayload) {
  if (!process.env.RESEND_API_KEY) return { ok: false as const, error: "Resend não está configurado." }

  const inviteUrl = absoluteAppUrl(`/invite/${payload.inviteToken}`, payload.request)
  const mailboxLine = payload.mailboxEmail
    ? payload.role === "admin"
      ? ` como administrador(a) e activar <strong>${escapeHtml(payload.mailboxEmail)}</strong>`
      : ` e activar o endereço <strong>${escapeHtml(payload.mailboxEmail)}</strong>`
    : " como administrador(a) da organização"

  const subject = `Convite para ${payload.organizationName} — PinPoint Correio`
  const greeting = `Olá ${payload.fullName},`
  const bodyHtml = `<p style="margin:0 0 12px;">Foi convidado(a) para <strong>${escapeHtml(payload.organizationName)}</strong>${mailboxLine}.</p><p style="margin:0;">Esta ligação é de uso único e expira em 72 horas.</p>`
  const text = `Olá ${payload.fullName},\n\nFoi convidado(a) para ${payload.organizationName}${payload.mailboxEmail ? ` e activar ${payload.mailboxEmail}` : ""}.\n\nAbra esta ligação (válida 72 horas):\n${inviteUrl}\n\nSe não esperava este convite, ignore este e-mail.`

  const resend = new Resend(process.env.RESEND_API_KEY)
  const templateId = process.env.RESEND_INVITE_TEMPLATE_ID?.trim()
  const from = await getSystemMailFrom()

  if (templateId) {
    const sent = await resend.emails.send({
      from,
      to: [payload.to],
      subject,
      template: {
        id: templateId,
        variables: {
          FULL_NAME: payload.fullName,
          ORGANIZATION_NAME: payload.organizationName,
          INVITE_URL: inviteUrl,
          MAILBOX_EMAIL: payload.mailboxEmail || "",
          ROLE: payload.role,
        },
      },
    })
    if (sent.error) return { ok: false as const, error: sent.error.message }
    return { ok: true as const, inviteUrl }
  }

  const sent = await resend.emails.send({
    from,
    to: [payload.to],
    subject,
    text,
    html: brandedEmailHtml({
      title: "Aceitar convite",
      greeting,
      bodyHtml,
      ctaLabel: "Aceitar convite",
      ctaUrl: inviteUrl,
      footnote: "Se não esperava este convite, pode ignorar este e-mail. A PinPoint nunca pede a sua palavra-passe por mensagem.",
    }),
  })
  if (sent.error) return { ok: false as const, error: sent.error.message }
  return { ok: true as const, inviteUrl }
}

export async function sendPasswordResetEmail(options: {
  to: string
  fullName: string
  actionLink: string
}) {
  if (!process.env.RESEND_API_KEY) return { ok: false as const, error: "Resend não está configurado." }

  const resend = new Resend(process.env.RESEND_API_KEY)
  const from = await getSystemMailFrom()
  const subject = "Reposição da palavra-passe — PinPoint Correio"
  const text = `Olá ${options.fullName},\n\nUse esta ligação segura para definir uma nova palavra-passe:\n\n${options.actionLink}\n\nSe não pediu esta reposição, ignore este e-mail.`
  const html = brandedEmailHtml({
    title: "Reposição de palavra-passe",
    greeting: `Olá ${options.fullName},`,
    bodyHtml: "<p style=\"margin:0;\">Recebemos um pedido para definir uma nova palavra-passe na sua conta PinPoint Correio.</p>",
    ctaLabel: "Definir palavra-passe",
    ctaUrl: options.actionLink,
    footnote: "Se não pediu esta reposição, pode ignorar este e-mail.",
  })

  const sent = await resend.emails.send({ from, to: [options.to], subject, text, html })
  if (sent.error) return { ok: false as const, error: sent.error.message }
  return { ok: true as const }
}

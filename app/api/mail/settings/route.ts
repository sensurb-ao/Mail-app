import { NextResponse } from "next/server"
import { sanitizeMailHtml, stripHtml } from "@/lib/mail-html"
import {
  avatarPublicUrl,
  loadSignatureDocument,
  removeProfileAvatar,
  saveSignatureDocument,
  storeProfileAvatar,
} from "@/lib/profile-avatars"
import { getUserMailboxContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"

const MAX_SIGNATURE = 100_000

type ProfileMeta = {
  full_name?: string
  avatar_path?: string | null
  signature_html?: string | null
  signature_text?: string | null
  signature_path?: string | null
}

function cleanName(value: unknown) {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : ""
  if (name.length < 2 || name.length > 120) return null
  return name
}

function cleanSignature(htmlValue: unknown) {
  const raw = typeof htmlValue === "string" ? htmlValue : ""
  const html = sanitizeMailHtml(raw, { signature: true }).slice(0, MAX_SIGNATURE)
  const text = stripHtml(html).slice(0, MAX_SIGNATURE)
  const hasImage = /<img\b/i.test(html)
  if (!text.trim() && !hasImage) return { html: null as string | null, text: null as string | null }
  return { html: html || null, text: text || (hasImage ? "[imagem]" : null) }
}

function readMeta(user: { user_metadata?: Record<string, unknown> } | null | undefined): ProfileMeta {
  const meta = (user?.user_metadata ?? {}) as ProfileMeta
  return {
    full_name: typeof meta.full_name === "string" ? meta.full_name : undefined,
    avatar_path: typeof meta.avatar_path === "string" ? meta.avatar_path : meta.avatar_path === null ? null : undefined,
    signature_html: typeof meta.signature_html === "string" ? meta.signature_html : meta.signature_html === null ? null : undefined,
    signature_text: typeof meta.signature_text === "string" ? meta.signature_text : meta.signature_text === null ? null : undefined,
    signature_path: typeof meta.signature_path === "string" ? meta.signature_path : meta.signature_path === null ? null : undefined,
  }
}

export async function GET() {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })

  const admin = createAdminClient()
  const [{ data: authUser }, { data: mailbox }] = await Promise.all([
    admin.auth.admin.getUserById(context.user.id),
    admin
      .from("mailboxes")
      .select("id,email,display_name")
      .eq("id", context.mailbox.id)
      .eq("organization_id", context.organizationId)
      .maybeSingle(),
  ])

  const meta = readMeta(authUser.user)
  const signature = await loadSignatureDocument(
    context.organizationId,
    context.user.id,
    meta.signature_html ?? context.mailbox.signature_html,
    meta.signature_text ?? context.mailbox.signature_text,
  )

  return NextResponse.json({
    fullName: context.fullName,
    email: context.email,
    mailboxEmail: mailbox?.email ?? context.mailbox.email,
    displayName: mailbox?.display_name ?? context.mailbox.display_name,
    signatureHtml: signature.html,
    signatureText: signature.text,
    avatarUrl: avatarPublicUrl(meta.avatar_path ?? context.avatarPath),
    organizationName: context.organizationName,
  })
}

export async function PATCH(request: Request) {
  const context = await getUserMailboxContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })

  const form = await request.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 })

  const fullName = cleanName(form.get("fullName"))
  if (!fullName) return NextResponse.json({ error: "O nome deve ter entre 2 e 120 caracteres." }, { status: 400 })

  const displayName = cleanName(form.get("displayName")) ?? fullName
  const signature = cleanSignature(form.get("signatureHtml"))
  const removeAvatar = String(form.get("removeAvatar") || "") === "1"
  const avatarFile = form.get("avatar")
  const hasAvatar = avatarFile instanceof File && avatarFile.size > 0

  const admin = createAdminClient()
  const { data: authUser, error: authLoadError } = await admin.auth.admin.getUserById(context.user.id)
  if (authLoadError || !authUser.user) {
    return NextResponse.json({ error: authLoadError?.message || "Não foi possível carregar o perfil." }, { status: 500 })
  }

  const previousMeta = readMeta(authUser.user)
  let nextAvatarPath = previousMeta.avatar_path ?? null

  try {
    if (removeAvatar) {
      await removeProfileAvatar(nextAvatarPath)
      nextAvatarPath = null
    } else if (hasAvatar) {
      nextAvatarPath = await storeProfileAvatar(avatarFile, context.organizationId, context.user.id, nextAvatarPath)
    }
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "Não foi possível atualizar a imagem." }, { status: 400 })
  }

  const { error: memberError } = await admin
    .from("organization_members")
    .update({ full_name: fullName })
    .eq("organization_id", context.organizationId)
    .eq("user_id", context.user.id)

  if (memberError) {
    if (nextAvatarPath && nextAvatarPath !== previousMeta.avatar_path) await removeProfileAvatar(nextAvatarPath)
    return NextResponse.json({ error: memberError.message || "Não foi possível atualizar o nome da conta." }, { status: 500 })
  }

  const { error: mailboxError } = await admin
    .from("mailboxes")
    .update({ display_name: displayName })
    .eq("id", context.mailbox.id)
    .eq("organization_id", context.organizationId)

  if (mailboxError) {
    await admin
      .from("organization_members")
      .update({ full_name: context.fullName })
      .eq("organization_id", context.organizationId)
      .eq("user_id", context.user.id)
    return NextResponse.json({ error: mailboxError.message || "Não foi possível atualizar o nome de envio." }, { status: 500 })
  }

  let signaturePath: string | null = null
  try {
    signaturePath = await saveSignatureDocument(context.organizationId, context.user.id, signature.html, signature.text)
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "Não foi possível guardar a assinatura." }, { status: 500 })
  }

  const nextMeta = {
    ...authUser.user.user_metadata,
    full_name: fullName,
    avatar_path: nextAvatarPath,
    signature_path: signaturePath,
    // Keep a short marker only; full HTML lives in storage to avoid auth metadata limits.
    signature_html: null,
    signature_text: signature.text?.slice(0, 280) ?? null,
  }

  const { error: metaError } = await admin.auth.admin.updateUserById(context.user.id, {
    user_metadata: nextMeta,
  })

  if (metaError) {
    return NextResponse.json({ error: metaError.message || "Não foi possível actualizar os metadados do perfil." }, { status: 500 })
  }

  void admin.from("audit_logs").insert({
    organization_id: context.organizationId,
    actor_user_id: context.user.id,
    action: "mail.settings.updated",
    resource_type: "mailbox",
    resource_id: context.mailbox.id,
    metadata: { fullName, displayName, hasSignature: Boolean(signature.html), avatarChanged: hasAvatar || removeAvatar },
  })

  return NextResponse.json({
    ok: true,
    fullName,
    displayName,
    signatureHtml: signature.html ?? "",
    signatureText: signature.text ?? "",
    avatarUrl: avatarPublicUrl(nextAvatarPath),
  })
}

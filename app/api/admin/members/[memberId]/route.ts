import { NextResponse } from "next/server"
import { absoluteAppUrl } from "@/lib/app-url"
import { getAdminContext } from "@/lib/server-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendPasswordResetEmail } from "@/lib/transactional-email"
import { getPlatformDefaultDomain } from "@/lib/platform-settings"
import { deleteUserIfOrphaned, removeUserProfileFiles } from "@/lib/account-deletion"

export async function PATCH(request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { memberId } = await params
  const body = await request.json().catch(() => null)
  const action = body?.action
  const admin = createAdminClient()
  const { data: member } = await admin.from("organization_members").select("id,user_id,personal_email,full_name,role,status").eq("id", memberId).eq("organization_id", context.organizationId).maybeSingle()
  if (!member) return NextResponse.json({ error: "Membro não encontrado." }, { status: 404 })
  if (member.user_id === context.user.id && (action === "suspend" || action === "restore")) return NextResponse.json({ error: "Não pode alterar o seu próprio estado de acesso." }, { status: 409 })

  if (action === "update") {
    const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : ""
    const personalEmail = typeof body?.personalEmail === "string" ? body.personalEmail.trim().toLowerCase() : ""
    const role = body?.role
    const mailboxId = typeof body?.mailboxId === "string" && body.mailboxId ? body.mailboxId : null
    if (fullName.length < 2 || fullName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail) || (role !== "admin" && role !== "user")) {
      return NextResponse.json({ error: "Indique um nome, e-mail pessoal e função válidos." }, { status: 400 })
    }
    if (role === "user" && !mailboxId) return NextResponse.json({ error: "Escolha um endereço de e-mail para este utilizador." }, { status: 400 })
    if (member.user_id === context.user.id && role !== member.role) return NextResponse.json({ error: "Não pode alterar a sua própria função." }, { status: 409 })

    const { data: duplicate, error: duplicateError } = await admin.from("organization_members").select("id").eq("organization_id", context.organizationId).eq("personal_email", personalEmail).neq("id", member.id).maybeSingle()
    if (duplicateError) return NextResponse.json({ error: "Não foi possível verificar o e-mail pessoal." }, { status: 500 })
    if (duplicate) return NextResponse.json({ error: "Este e-mail pessoal já pertence a outro membro da organização." }, { status: 409 })

    const { data: currentMailbox, error: currentMailboxError } = await admin.from("mailboxes").select("id").eq("organization_id", context.organizationId).eq("assigned_user_id", member.user_id).maybeSingle()
    if (currentMailboxError) return NextResponse.json({ error: "Não foi possível verificar a caixa de e-mail actual." }, { status: 500 })

    let targetMailboxId: string | null = null
    if (mailboxId) {
      const { data: targetMailbox, error: targetMailboxError } = await admin.from("mailboxes").select("id,assigned_user_id").eq("id", mailboxId).eq("organization_id", context.organizationId).eq("status", "active").maybeSingle()
      if (targetMailboxError) return NextResponse.json({ error: "Não foi possível verificar o endereço seleccionado." }, { status: 500 })
      if (!targetMailbox || (targetMailbox.assigned_user_id && targetMailbox.assigned_user_id !== member.user_id)) {
        return NextResponse.json({ error: "Escolha um endereço activo que não esteja atribuído a outra pessoa." }, { status: 409 })
      }
      targetMailboxId = targetMailbox.id
    }

    const oldName = member.full_name
    const oldEmail = member.personal_email
    const oldRole = member.role
    if (targetMailboxId && targetMailboxId !== currentMailbox?.id) {
      const { data: assigned, error: assignError } = await admin.from("mailboxes").update({ assigned_user_id: member.user_id }).eq("id", targetMailboxId).eq("organization_id", context.organizationId).is("assigned_user_id", null).select("id").maybeSingle()
      if (assignError || !assigned) return NextResponse.json({ error: "Esse endereço acabou de ser atribuído a outra pessoa. Actualize e tente novamente." }, { status: 409 })
    }

    const { error: memberError } = await admin.from("organization_members").update({ full_name: fullName, personal_email: personalEmail, role }).eq("id", member.id).eq("organization_id", context.organizationId)
    if (memberError) {
      if (targetMailboxId && targetMailboxId !== currentMailbox?.id) await admin.from("mailboxes").update({ assigned_user_id: null }).eq("id", targetMailboxId).eq("assigned_user_id", member.user_id)
      return NextResponse.json({ error: memberError.code === "23505" ? "Este e-mail pessoal já pertence a outro membro da organização." : "Não foi possível actualizar os dados do membro." }, { status: memberError.code === "23505" ? 409 : 500 })
    }

    const { error: authError } = await admin.auth.admin.updateUserById(member.user_id, {
      email: personalEmail,
      user_metadata: { full_name: fullName },
    })
    if (authError) {
      await admin.from("organization_members").update({ full_name: oldName, personal_email: oldEmail, role: oldRole }).eq("id", member.id).eq("organization_id", context.organizationId)
      if (targetMailboxId && targetMailboxId !== currentMailbox?.id) await admin.from("mailboxes").update({ assigned_user_id: null }).eq("id", targetMailboxId).eq("assigned_user_id", member.user_id)
      return NextResponse.json({ error: "Não foi possível actualizar o perfil da conta. Verifique o e-mail e tente novamente." }, { status: 409 })
    }

    if (currentMailbox && currentMailbox.id !== targetMailboxId) {
      const { error: releaseError } = await admin.from("mailboxes").update({ assigned_user_id: null }).eq("id", currentMailbox.id).eq("organization_id", context.organizationId).eq("assigned_user_id", member.user_id)
      if (releaseError) return NextResponse.json({ error: "O perfil foi actualizado, mas o endereço anterior não pôde ser libertado." }, { status: 500 })
    }

    await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "member.updated", resource_type: "organization_member", resource_id: member.id, metadata: { role, mailbox_id: targetMailboxId ?? "" } })
    return NextResponse.json({ ok: true, emailChanged: personalEmail !== oldEmail })
  }

  if (action === "suspend" || action === "restore") {
    const status = action === "suspend" ? "suspended" : "active"
    const { error } = await admin.from("organization_members").update({ status }).eq("id", member.id).eq("organization_id", context.organizationId)
    if (error) return NextResponse.json({ error: "Não foi possível actualizar o acesso do membro." }, { status: 500 })
    await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: action === "suspend" ? "member.suspended" : "member.restored", resource_type: "organization_member", resource_id: member.id })
    return NextResponse.json({ ok: true, status })
  }

  if (action === "reset") {
    const defaultDomain = await getPlatformDefaultDomain()
    if (!process.env.RESEND_API_KEY || !defaultDomain) return NextResponse.json({ error: "O envio de e-mail não está configurado." }, { status: 503 })
    const redirectTo = absoluteAppUrl("/auth/callback?next=/auth/reset-password", request)
    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: member.personal_email, options: { redirectTo } })
    const actionLink = data?.properties?.action_link
    if (error || !actionLink) return NextResponse.json({ error: "Não foi possível criar uma ligação segura de reposição." }, { status: 502 })
    const sent = await sendPasswordResetEmail({ to: member.personal_email, fullName: member.full_name, actionLink })
    if (!sent.ok) return NextResponse.json({ error: "Não foi possível entregar o e-mail de reposição." }, { status: 502 })
    await admin.from("audit_logs").insert({ organization_id: context.organizationId, actor_user_id: context.user.id, action: "member.password_reset_sent", resource_type: "organization_member", resource_id: member.id })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: "Acção não suportada." }, { status: 400 })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const context = await getAdminContext()
  if ("error" in context) return NextResponse.json({ error: context.error }, { status: context.status })

  const { memberId } = await params
  const admin = createAdminClient()
  const { data: member } = await admin
    .from("organization_members")
    .select("id,user_id,full_name,personal_email,role")
    .eq("id", memberId)
    .eq("organization_id", context.organizationId)
    .maybeSingle()

  if (!member) return NextResponse.json({ error: "Membro não encontrado." }, { status: 404 })
  if (member.user_id === context.user.id) {
    return NextResponse.json({ error: "Não pode remover a sua própria conta." }, { status: 409 })
  }

  const { error: releaseError } = await admin
    .from("mailboxes")
    .update({ assigned_user_id: null })
    .eq("organization_id", context.organizationId)
    .eq("assigned_user_id", member.user_id)
  if (releaseError) return NextResponse.json({ error: "Não foi possível libertar o endereço atribuído." }, { status: 500 })

  const { error: deleteMemberError } = await admin
    .from("organization_members")
    .delete()
    .eq("id", member.id)
    .eq("organization_id", context.organizationId)
  if (deleteMemberError) return NextResponse.json({ error: "Não foi possível remover o membro da organização." }, { status: 500 })

  await removeUserProfileFiles(context.organizationId, member.user_id)
  const deleted = await deleteUserIfOrphaned(member.user_id)

  await admin.from("audit_logs").insert({
    organization_id: context.organizationId,
    actor_user_id: context.user.id,
    action: "member.removed",
    resource_type: "organization_member",
    resource_id: member.id,
    metadata: { email: member.personal_email, role: member.role, accountDeleted: String(deleted.deleted) },
  })

  if (deleted.error) {
    return NextResponse.json({ error: "O membro foi removido da organização, mas não foi possível apagar a conta de autenticação." }, { status: 500 })
  }

  return NextResponse.json({ ok: true, accountDeleted: deleted.deleted }, { headers: { "Cache-Control": "no-store" } })
}

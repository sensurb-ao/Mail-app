import { AuthLockup, AuthShell } from "@/components/shared/auth-shell"
import { ResetPassword } from "@/components/reset-password"
import { createClient } from "@/lib/supabase/server"

export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return (
      <AuthShell>
        <AuthLockup />
        <p className="auth-eyebrow">Segurança da conta</p>
        <h1 className="auth-heading">Ligação necessária</h1>
        <div className="auth-intro">
          <p>Abra a ligação de reposição enviada para o seu e-mail pessoal para definir uma nova palavra-passe.</p>
        </div>
        <p className="auth-footnote"><a href="/">Voltar ao início de sessão</a></p>
      </AuthShell>
    )
  }
  return <ResetPassword />
}

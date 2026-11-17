import { ResetPassword } from "@/components/reset-password"
import { createClient } from "@/lib/supabase/server"

export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return <main className="platform-login"><section className="login-card"><h1>Reset link required</h1><p className="login-subtitle">Open the password reset link sent to your personal email.</p></section></main>
  return <ResetPassword />
}

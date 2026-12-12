import { AuthLockup, AuthShell } from "@/components/shared/auth-shell"

export function AccessState({ title, message }: { title: string; message: string }) {
  return (
    <AuthShell>
      <AuthLockup />
      <p className="auth-eyebrow">Acesso</p>
      <h1 className="auth-heading">{title}</h1>
      <div className="auth-intro">
        <p>{message}</p>
      </div>
      <form className="auth-form" action="/auth/signout" method="post">
        <button className="auth-submit" type="submit">Terminar sessão</button>
      </form>
      <p className="auth-footnote"><a href="/">Ir para o início</a></p>
    </AuthShell>
  )
}

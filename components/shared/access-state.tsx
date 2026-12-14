import { AuthLockup, AuthShell } from "@/components/shared/auth-shell"

export function AccessState({
  title,
  message,
  primaryAction,
}: {
  title: string
  message: string
  primaryAction?: { label: string; href: string }
}) {
  return (
    <AuthShell>
      <AuthLockup />
      <p className="auth-eyebrow">Acesso</p>
      <h1 className="auth-heading">{title}</h1>
      <div className="auth-intro">
        <p>{message}</p>
      </div>
      {primaryAction ? (
        <div className="auth-form" style={{ gap: 10 }}>
          <a className="auth-submit" href={primaryAction.href} style={{ textDecoration: "none" }}>
            {primaryAction.label}
          </a>
          <form action="/auth/signout" method="post">
            <button className="btn btn-secondary" type="submit" style={{ width: "100%" }}>Terminar sessão</button>
          </form>
        </div>
      ) : (
        <form className="auth-form" action="/auth/signout" method="post">
          <button className="auth-submit" type="submit">Terminar sessão</button>
        </form>
      )}
      <p className="auth-footnote"><a href="/">Ir para o início</a></p>
    </AuthShell>
  )
}

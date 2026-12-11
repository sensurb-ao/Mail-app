export function AccessState({ title, message }: { title: string; message: string }) {
  return (
    <main className="platform-login">
      <section className="login-card">
        <img className="brand-mark" src="/pinpoint-icon.png" alt="Pinpoint" width={36} height={36} />
        <h1>{title}</h1>
        <p className="login-subtitle">{message}</p>
        <form action="/auth/signout" method="post">
          <button className="secondary-action" type="submit">Terminar sessão</button>
        </form>
      </section>
    </main>
  )
}

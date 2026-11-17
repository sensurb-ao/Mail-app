export function AccessState({ title, message }: { title: string; message: string }) {
  return (
    <main className="platform-login">
      <section className="login-card">
        <div className="brand-mark" aria-hidden="true">M</div>
        <h1>{title}</h1>
        <p className="login-subtitle">{message}</p>
        <form action="/auth/signout" method="post">
          <button className="secondary-action" type="submit">Sign out</button>
        </form>
      </section>
    </main>
  )
}

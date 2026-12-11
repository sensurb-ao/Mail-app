"use client"

import { FormEvent, useState } from "react"
import useSWR from "swr"
import { useRouter } from "next/navigation"

type Invitation = { name: string; mailbox: string | null; role: "admin" | "user"; organization: string }

export function AcceptInvitation({ token }: { token: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState("")
  const { data, error, isLoading } = useSWR<Invitation>(`/api/invitations/${encodeURIComponent(token)}`, async (url: string) => {
    const response = await fetch(url, { cache: "no-store" })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Este convite já não é válido.")
    return result
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    setPending(true)
    setNotice("")
    const form = new FormData(formElement)
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: form.get("password") }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Não foi possível activar esta conta.")
      setNotice("Conta activada. Inicie sessão para continuar.")
      router.push("/")
      router.refresh()
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Não foi possível activar esta conta.")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="platform-login">
      <section className="login-card" aria-labelledby="invite-title">
        <img className="brand-mark" src="/pinpoint-icon.png" alt="Pinpoint" width={36} height={36} />
        <p className="eyebrow">MAILROOM · CONVITE</p>
        <h1 id="invite-title">Active a sua conta</h1>
        {isLoading && <p className="login-subtitle">A verificar convite…</p>}
        {error && <p className="form-error" role="alert">{error.message}</p>}
        {data && <>
          <p className="login-subtitle">{data.name}, defina uma palavra-passe para entrar em <strong>{data.organization}</strong>{data.mailbox ? <> e activar <strong>{data.mailbox}</strong></> : " como administrador"}.</p>
          <form className="platform-form" onSubmit={submit}>
            <label htmlFor="invite-password">Palavra-passe</label>
            <input id="invite-password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required />
            <p className="field-help">Utilize pelo menos 12 caracteres.</p>
            {notice && <p role="status" className="inline-notice">{notice}</p>}
            <button className="primary-action" type="submit" disabled={pending}>{pending ? "A activar…" : "Activar conta"}</button>
          </form>
        </>}
        <a className="text-action setup-back" href="/">Voltar ao início de sessão</a>
      </section>
    </main>
  )
}

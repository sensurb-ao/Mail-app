import type { ReactNode } from "react"
import { CheckCircle2, Mail, ShieldCheck } from "lucide-react"

export function AuthLockup() {
  return (
    <div className="auth-lockup">
      <img src="/brand/pinpoint-simbolo-jade.svg" alt="" width={34} height={46} />
      <span>PinPoint</span>
    </div>
  )
}

/**
 * Split authentication layout inspired by the Pinpoint brand reference:
 * a clean white form panel on the left and a dark product visual on the right.
 * Used by every access screen (login, invite, password reset, access states)
 * so the whole entry experience stays consistent.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="auth-shell">
      <section className="auth-panel">
        <div className="auth-panel-inner">{children}</div>
        <footer className="auth-panel-foot">PinPoint · Correio profissional para organizações</footer>
      </section>

      <aside className="auth-visual" aria-label="Sobre a PinPoint">
        <div className="auth-visual-top" aria-hidden="true">
          <span className="auth-visual-badge">
            <img src="/brand/pinpoint-simbolo-jade.svg" alt="" width={18} height={24} />
            <span>PinPoint</span>
          </span>
        </div>

        <div className="auth-scene" aria-hidden="true">
          <svg className="auth-scene-paths" viewBox="0 0 760 700" fill="none" preserveAspectRatio="xMidYMid slice">
            <path d="M120 500C220 500 260 380 380 380s180 90 280 90" stroke="#32E6A0" strokeOpacity=".5" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" />
            <path d="M90 430C200 430 240 300 360 300s180 30 280 30" stroke="#32E6A0" strokeOpacity=".32" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" />
            <path d="M180 620c100 0 150-100 290-100s130 40 210 40" stroke="#32E6A0" strokeOpacity=".28" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" />
            <path d="M420 240c50 0 80 60 140 60" stroke="#32E6A0" strokeOpacity=".4" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" />
          </svg>

          <div className="auth-float auth-float-a">
            <span className="auth-float-icon"><Mail /></span>
            <div className="auth-float-lines"><span /><span /></div>
          </div>
          <div className="auth-float auth-float-b">
            <span className="auth-float-icon"><Mail /></span>
            <div className="auth-float-lines"><span /><span /></div>
          </div>
          <div className="auth-float auth-float-c">
            <span className="auth-float-icon"><Mail /></span>
            <div className="auth-float-lines"><span /><span /></div>
          </div>

          <span className="auth-chip auth-chip-a"><CheckCircle2 /> Entrega segura</span>
          <span className="auth-chip auth-chip-b"><ShieldCheck /> Fim a fim</span>
        </div>

        <div className="auth-visual-copy">
          <h2>O correio da sua organização, simples e seguro.</h2>
          <div className="auth-visual-foot">
            <span>© PinPoint Technologies</span>
            <a href="https://pinpoint.co.ao" target="_blank" rel="noreferrer">Sobre a PinPoint</a>
          </div>
        </div>
      </aside>
    </main>
  )
}

import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: "PinPoint — Correio seguro para organizações",
  description: "Correio empresarial isolado por organização, com provisionamento de domínios, convites de equipa e caixas privadas.",
  icons: {
    icon: [
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/pinpoint-icon.png", sizes: "1024x1024", type: "image/png" },
    ],
    apple: [{ url: "/pinpoint-icon.png" }],
    shortcut: ["/favicon-32.png"],
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f4f8f7',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt" suppressHydrationWarning>
      <body className="antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}

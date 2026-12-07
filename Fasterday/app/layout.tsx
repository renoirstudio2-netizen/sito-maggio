import type { Metadata } from 'next'

import './globals.css'
import { fontUi } from '@/lib/font-ui-aeonik'

export const metadata: Metadata = {
  title: 'Fasterday',
  description: "L'AI pensata per gli uffici commerciali",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className={fontUi.variable}>
      <body className="min-h-dvh bg-bg text-base text-ink antialiased">{children}</body>
    </html>
  )
}

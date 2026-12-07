import { redirect } from 'next/navigation'

import { BannerUe } from '@/components/app/banner-ue'
import { Sidebar } from '@/components/app/sidebar'
import { sessioneCorrente } from '@/lib/auth/sessione'

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const sessione = await sessioneCorrente()

  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const iniziale = (sessione.utente.email ?? 'U').slice(0, 1).toUpperCase()

  return (
    <div className="flex min-h-dvh bg-bg">
      <Sidebar
        organizzazione={{ nome: sessione.organizzazione.name, logoUrl: sessione.organizzazione.logo_url }}
        utente={{ email: sessione.utente.email, iniziale }}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        {children}
        <div className="mt-auto">
          <BannerUe />
        </div>
      </div>
    </div>
  )
}

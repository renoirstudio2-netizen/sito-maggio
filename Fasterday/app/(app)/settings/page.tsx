import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

export const metadata: Metadata = { title: 'Impostazioni · Fasterday' }

const VOCI = [
  {
    href: '/settings/mail',
    titolo: 'Caselle',
    descrizione: 'Collega Gmail o Outlook: leggiamo le richieste e spediamo i preventivi da lì.',
  },
]

export default function Pagina() {
  return (
    <main className="mx-auto w-full max-w-[900px] px-5 py-8 md:px-8">
      <h1 className="text-page font-medium">Impostazioni</h1>
      <p className="mt-1 max-w-[56ch] text-base text-ink-2">
        Poche cose, quelle che servono: la casella da cui lavori e chi può entrare.
      </p>

      <div className="mt-6 flex flex-col gap-3">
        {VOCI.map((voce) => (
          <Link key={voce.href} href={voce.href} className="group block">
            <div className="glass flex items-center gap-3 rounded-card p-4 transition group-hover:bg-white/80">
              <div className="min-w-0 flex-1">
                <p className="text-card font-medium">{voce.titolo}</p>
                <p className="text-meta text-ink-2">{voce.descrizione}</p>
              </div>
              <ArrowRight size={16} strokeWidth={1.5} className="text-ink-3" aria-hidden />
            </div>
          </Link>
        ))}
      </div>

      <p className="mt-6 text-meta text-ink-3">Membri, autopilot e gestione dati arrivano con P11.</p>
    </main>
  )
}

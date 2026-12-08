'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3,
  BookOpen,
  ChevronLeft,
  FileText,
  GraduationCap,
  Home,
  MailCheck,
  Inbox,
  LogOut,
  PanelLeft,
  Send,
  Settings,
  Users,
  Waypoints,
} from 'lucide-react'

import { cn } from '@/lib/utils'

/** Voci principali. Impostazioni sta in fondo, staccata. */
const VOCI = [
  { href: '/', etichetta: 'Home', icona: Home },
  { href: '/dashboard', etichetta: 'Dashboard', icona: BarChart3 },
  { href: '/requests', etichetta: 'Richieste', icona: Inbox },
  { href: '/quotes', etichetta: 'Preventivi', icona: FileText },
  { href: '/pipeline', etichetta: 'Trattative', icona: Waypoints },
  { href: '/customers', etichetta: 'Clienti', icona: Users },
  { href: '/knowledge', etichetta: 'Memoria aziendale', icona: BookOpen },
  { href: '/followups', etichetta: 'Follow-up', icona: MailCheck },
  { href: '/uscita', etichetta: 'Uscita', icona: Send },
  { href: '/impara', etichetta: 'Impara', icona: GraduationCap },
]

const IMPOSTAZIONI = { href: '/settings', etichetta: 'Impostazioni', icona: Settings }

export function Sidebar({
  organizzazione,
  utente,
}: {
  organizzazione: { nome: string; logoUrl: string | null }
  utente: { email: string | null; iniziale: string }
}) {
  const percorso = usePathname()
  const [aperta, setAperta] = React.useState(true)

  function voceAttiva(href: string) {
    return href === '/' ? percorso === '/' : percorso.startsWith(href)
  }

  function Voce({
    href,
    etichetta,
    icona: Icona,
  }: {
    href: string
    etichetta: string
    icona: typeof Home
  }) {
    const attiva = voceAttiva(href)
    return (
      <Link
        href={href}
        aria-current={attiva ? 'page' : undefined}
        title={aperta ? undefined : etichetta}
        className={cn(
          'flex items-center gap-2.5 rounded-input px-2.5 py-2 text-base font-medium transition',
          attiva
            ? 'bg-white/80 text-ink shadow-soft'
            : 'text-ink-2 hover:bg-white/50 hover:text-ink',
        )}
      >
        <Icona size={16} strokeWidth={1.5} aria-hidden />
        {aperta ? <span className="min-w-0 flex-1">{etichetta}</span> : null}
      </Link>
    )
  }

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-beige transition-all duration-200 md:flex',
        aperta ? 'w-58' : 'w-[68px]',
      )}
    >
      {/* Solo il logo: il nome dell'azienda sta in fondo */}
      <div className="flex items-center px-4 py-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={organizzazione.logoUrl ?? '/logo.png'}
          alt="Fasterday"
          className={cn(
            'shrink-0 object-contain object-left',
            aperta ? 'h-5 w-auto max-w-[126px]' : 'h-6 w-6 object-cover',
          )}
        />
        <button
          type="button"
          onClick={() => setAperta((valore) => !valore)}
          aria-label={aperta ? 'Comprimi menu' : 'Espandi menu'}
          className={cn(
            'inline-flex h-7 w-7 items-center justify-center rounded-input text-ink-3 transition hover:bg-ink/[0.05] hover:text-ink',
            aperta ? 'ml-auto' : 'ml-0',
          )}
        >
          {aperta ? (
            <ChevronLeft size={16} strokeWidth={1.5} aria-hidden />
          ) : (
            <PanelLeft size={16} strokeWidth={1.5} aria-hidden />
          )}
        </button>
      </div>

      <nav className="mt-1 flex flex-1 flex-col gap-0.5 px-2">
        {VOCI.map((voce) => (
          <Voce key={voce.href} {...voce} />
        ))}
      </nav>

      {/* Nome azienda + Impostazioni, sopra la riga utente */}
      <div className="flex flex-col gap-0.5 border-t border-line px-2 pb-2 pt-3">
        {aperta ? (
          <p className="w-fit max-w-full break-words px-2.5 pb-1 text-base font-medium leading-snug text-ink">
            {organizzazione.nome}
          </p>
        ) : null}
        <Voce {...IMPOSTAZIONI} />
      </div>

      <div className="flex items-center gap-2 border-t border-line p-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill bg-ink text-meta text-surface">
          {utente.iniziale}
        </span>
        {aperta ? (
          <p className="min-w-0 flex-1 break-words text-meta leading-snug text-ink-2">
            {utente.email ?? 'Utente'}
          </p>
        ) : null}
        <form action="/auth/esci" method="post">
          <button
            type="submit"
            aria-label="Esci"
            className="inline-flex h-7 w-7 items-center justify-center rounded-input text-ink-3 transition hover:bg-ink/[0.05] hover:text-ink"
          >
            <LogOut size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </form>
      </div>
    </aside>
  )
}

'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BookOpen,
  ChevronLeft,
  Home,
  Inbox,
  LogOut,
  PanelLeft,
  FileText,
  Settings,
  Users,
  Waypoints,
} from 'lucide-react'

import { cn } from '@/lib/utils'

const VOCI = [
  { href: '/', etichetta: 'Home', icona: Home },
  { href: '/requests', etichetta: 'Richieste', icona: Inbox },
  { href: '/quotes', etichetta: 'Preventivi', icona: FileText },
  { href: '/pipeline', etichetta: 'Pipeline', icona: Waypoints },
  { href: '/customers', etichetta: 'Clienti', icona: Users },
  { href: '/knowledge', etichetta: 'Knowledge base', icona: BookOpen },
  { href: '/settings', etichetta: 'Impostazioni', icona: Settings },
]

export function Sidebar({
  organizzazione,
  utente,
}: {
  organizzazione: { nome: string; logoUrl: string | null }
  utente: { email: string | null; iniziale: string }
}) {
  const percorso = usePathname()
  const [aperta, setAperta] = React.useState(true)

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-beige transition-all duration-200 md:flex',
        aperta ? 'w-58' : 'w-[68px]',
      )}
    >
      <div className="flex items-center gap-2 px-4 py-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={organizzazione.logoUrl ?? '/logo.png'}
          alt={organizzazione.nome}
          className={
            aperta
              ? 'h-5 w-auto max-w-[128px] shrink-0 object-contain object-left'
              : 'h-6 w-6 shrink-0 object-cover object-left'
          }
        />
        {aperta ? (
          <span className="truncate text-base text-ink-2">{organizzazione.nome}</span>
        ) : null}
        <button
          type="button"
          onClick={() => setAperta((valore) => !valore)}
          aria-label={aperta ? 'Comprimi menu' : 'Espandi menu'}
          className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-input text-ink-3 transition hover:bg-ink/[0.05] hover:text-ink"
        >
          {aperta ? (
            <ChevronLeft size={16} strokeWidth={1.5} aria-hidden />
          ) : (
            <PanelLeft size={16} strokeWidth={1.5} aria-hidden />
          )}
        </button>
      </div>

      <nav className="mt-2 flex flex-1 flex-col gap-0.5 px-2">
        {VOCI.map((voce) => {
          const attiva = voce.href === '/' ? percorso === '/' : percorso.startsWith(voce.href)
          const Icona = voce.icona
          return (
            <Link
              key={voce.href}
              href={voce.href}
              aria-current={attiva ? 'page' : undefined}
              className={cn(
                'flex items-center gap-2.5 rounded-input px-2.5 py-2 text-base transition',
                attiva
                  ? 'bg-white/80 font-medium text-ink shadow-soft'
                  : 'text-ink-2 hover:bg-white/50 hover:text-ink',
              )}
            >
              <Icona size={16} strokeWidth={1.5} aria-hidden />
              {aperta ? <span className="truncate">{voce.etichetta}</span> : null}
            </Link>
          )
        })}
      </nav>

      <div className="flex items-center gap-2 border-t border-line p-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill bg-ink text-meta text-surface">
          {utente.iniziale}
        </span>
        {aperta ? (
          <div className="min-w-0 flex-1">
            <p className="truncate text-meta text-ink">{utente.email ?? 'Utente'}</p>
            <p className="text-meta text-ink-3">Amministratore</p>
          </div>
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

'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { History, Pin, Trash2, X } from 'lucide-react'

import { eliminaConversazione, fissaConversazione } from '@/app/(app)/chat/actions'

export type ConversazioneBreve = { id: string; title: string; pinned: boolean; updated_at: string }

/**
 * Cronologia delle chat (P18), accessibile dalla home prima di scrivere.
 * Pannello a destra, ricerca, fissa in alto, elimina.
 */
export function CronologiaChat({ conversazioni }: { conversazioni: ConversazioneBreve[] }) {
  const router = useRouter()
  const [aperta, setAperta] = React.useState(false)
  const [cerca, setCerca] = React.useState('')

  const visibili = conversazioni.filter((voce) =>
    voce.title.toLowerCase().includes(cerca.toLowerCase()),
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setAperta(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-pill border border-line bg-surface px-3 text-meta text-ink"
      >
        <History size={14} strokeWidth={1.5} aria-hidden /> Cronologia
      </button>

      {aperta ? (
        <div className="fixed inset-0 z-40 flex justify-end bg-ink/20" onClick={() => setAperta(false)}>
          <aside
            className="flex h-full w-full max-w-[340px] flex-col gap-2 bg-surface p-4 shadow-[-20px_0_60px_rgba(20,20,19,0.14)]"
            onClick={(evento) => evento.stopPropagation()}
          >
            <header className="flex items-center justify-between">
              <h2 className="text-card font-medium">Le tue chat</h2>
              <button
                type="button"
                onClick={() => setAperta(false)}
                aria-label="Chiudi"
                className="p-1 text-ink-3 hover:text-ink"
              >
                <X size={16} strokeWidth={1.5} aria-hidden />
              </button>
            </header>

            <input
              value={cerca}
              onChange={(evento) => setCerca(evento.target.value)}
              placeholder="Cerca…"
              className="h-9 rounded-input bg-ink/[0.04] px-3 text-meta text-ink placeholder:text-ink-3 focus-visible:outline-none"
            />

            <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
              {visibili.length === 0 ? (
                <li className="px-2 py-3 text-meta text-ink-3">Nessuna chat per ora.</li>
              ) : (
                visibili.map((voce) => (
                  <li key={voce.id} className="flex items-center gap-1">
                    <Link
                      href={`/chat/${voce.id}`}
                      onClick={() => setAperta(false)}
                      className="min-w-0 flex-1 truncate rounded-input px-2 py-1.5 text-meta text-ink hover:bg-ink/[0.04]"
                    >
                      {voce.pinned ? '📌 ' : ''}
                      {voce.title}
                    </Link>
                    <form
                      action={async () => {
                        await fissaConversazione(voce.id, !voce.pinned)
                      }}
                    >
                      <button type="submit" aria-label="Fissa" className="p-1 text-ink-3 hover:text-ink">
                        <Pin size={12} strokeWidth={1.5} aria-hidden />
                      </button>
                    </form>
                    <form
                      action={async () => {
                        await eliminaConversazione(voce.id)
                        router.refresh()
                      }}
                    >
                      <button
                        type="submit"
                        aria-label="Elimina"
                        className="p-1 text-ink-3 hover:text-[#CE0B00]"
                      >
                        <Trash2 size={12} strokeWidth={1.5} aria-hidden />
                      </button>
                    </form>
                  </li>
                ))
              )}
            </ul>
          </aside>
        </div>
      ) : null}
    </>
  )
}

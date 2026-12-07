'use client'

import * as React from 'react'
import { ArrowUp, Paperclip, Sparkles } from 'lucide-react'

import { Chip } from '@/components/ui/chip'
import { GlassPanel } from '@/components/ui/glass-panel'

const SUGGERIMENTI = ['Richieste', 'Preventivi', 'Clienti']

/**
 * Barra di comando della home. In P4 è l'interfaccia: la conversazione con
 * l'agente (P13) si collega qui.
 */
export function PromptBox() {
  const [valore, setValore] = React.useState('')

  return (
    <GlassPanel className="p-3">
      <label htmlFor="prompt" className="sr-only">
        Chiedi al tuo commerciale
      </label>
      <div className="flex items-start gap-2 px-1 pt-1">
        <Sparkles size={16} strokeWidth={1.5} className="mt-1 shrink-0 text-ink-3" aria-hidden />
        <textarea
          id="prompt"
          value={valore}
          onChange={(evento) => setValore(evento.target.value)}
          rows={1}
          placeholder="Chiedi al tuo commerciale…"
          className="min-h-[28px] w-full resize-none bg-transparent text-base text-ink placeholder:text-ink-3 focus-visible:outline-none"
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SUGGERIMENTI.map((suggerimento) => (
            <Chip key={suggerimento}>{suggerimento}</Chip>
          ))}
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill text-ink-3">
            <Paperclip size={16} strokeWidth={1.5} aria-hidden />
          </span>
        </div>
        <button
          type="button"
          aria-label="Invia"
          disabled={!valore.trim()}
          className="inline-flex h-9 w-9 items-center justify-center rounded-pill bg-ink text-surface transition hover:bg-ink/90 disabled:opacity-40"
        >
          <ArrowUp size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
    </GlassPanel>
  )
}

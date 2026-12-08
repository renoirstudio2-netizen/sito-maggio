'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUp, Loader2, Paperclip, Sparkles, X } from 'lucide-react'

import { Chip } from '@/components/ui/chip'
import { GlassPanel } from '@/components/ui/glass-panel'

const SUGGERIMENTI = [
  'Qual è il prodotto più economico a listino?',
  'Cosa devo fare oggi?',
  'Quanto ho in trattativa?',
]

type Allegato = { nome: string; testo: string }

/**
 * Barra della home (P18).
 * Al primo messaggio la conversazione viene creata e aperta subito: la domanda
 * non si perde e la risposta arriva dentro /chat/[id].
 */
export function PromptBox() {
  const router = useRouter()
  const [valore, setValore] = React.useState('')
  const [allegati, setAllegati] = React.useState<Allegato[]>([])
  const [inCorso, setInCorso] = React.useState(false)
  const [errore, setErrore] = React.useState<string | null>(null)

  async function allega(files: FileList | null) {
    if (!files?.length) return
    setErrore(null)

    for (const file of Array.from(files).slice(0, 3)) {
      const modulo = new FormData()
      modulo.append('file', file)

      const risposta = await fetch('/api/richieste/file', { method: 'POST', body: modulo })
      const dati = (await risposta.json()) as { testo?: string; errore?: string; letto?: boolean }

      if (!risposta.ok || !dati.letto || !dati.testo) {
        setErrore(`${file.name}: ${dati.errore ?? 'non leggibile'}`)
        continue
      }
      setAllegati((prima) => [...prima, { nome: file.name, testo: dati.testo! }].slice(0, 3))
    }
  }

  async function chiedi(domanda: string) {
    const pulita = domanda.trim()
    if ((!pulita && allegati.length === 0) || inCorso) return

    setInCorso(true)
    setErrore(null)

    try {
      const risposta = await fetch('/api/chat/nuova', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaggio: pulita || 'Guarda gli allegati e dimmi cosa serve.',
          allegati,
        }),
      })
      const dati = (await risposta.json()) as { conversazione?: string; errore?: string }

      if (!risposta.ok || !dati.conversazione) {
        setErrore(dati.errore ?? 'Non riesco ad aprire la chat.')
        return
      }

      router.push(`/chat/${dati.conversazione}`)
    } catch {
      setErrore('Connessione non riuscita. Riprova.')
    } finally {
      setInCorso(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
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
            onKeyDown={(evento) => {
              const nativo = evento.nativeEvent as KeyboardEvent
              if (evento.key === 'Enter' && !evento.shiftKey && !nativo.isComposing) {
                evento.preventDefault()
                void chiedi(valore)
              }
            }}
            rows={1}
            placeholder="Chiedi al tuo commerciale…"
            className="min-h-[28px] w-full resize-none bg-transparent text-base text-ink placeholder:text-ink-3 focus-visible:outline-none"
          />
        </div>

        {allegati.length ? (
          <ul className="mt-2 flex flex-wrap gap-1.5 px-1">
            {allegati.map((allegato) => (
              <li
                key={allegato.nome}
                className="inline-flex items-center gap-1 rounded-pill bg-ink/[0.06] px-2 py-1 text-meta text-ink-2"
              >
                {allegato.nome}
                <button
                  type="button"
                  aria-label={`Togli ${allegato.nome}`}
                  onClick={() =>
                    setAllegati((prima) => prima.filter((voce) => voce.nome !== allegato.nome))
                  }
                  className="text-ink-3 hover:text-ink"
                >
                  <X size={11} strokeWidth={1.5} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-2 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {SUGGERIMENTI.map((suggerimento) => (
              <button key={suggerimento} type="button" onClick={() => void chiedi(suggerimento)}>
                <Chip>{suggerimento}</Chip>
              </button>
            ))}
            <label className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-pill text-ink-3 hover:text-ink">
              <Paperclip size={16} strokeWidth={1.5} aria-hidden />
              <input
                type="file"
                multiple
                accept=".pdf,.xlsx,.xls,.docx,.txt,.md,.csv,.eml"
                onChange={(evento) => void allega(evento.target.files)}
                className="hidden"
              />
            </label>
          </div>
          <button
            type="button"
            aria-label="Invia"
            onClick={() => void chiedi(valore)}
            disabled={(!valore.trim() && allegati.length === 0) || inCorso}
            className="inline-flex h-9 w-9 items-center justify-center rounded-pill bg-ink text-surface transition hover:bg-ink/90 disabled:opacity-40"
          >
            {inCorso ? (
              <Loader2 size={16} strokeWidth={1.5} className="animate-spin" aria-hidden />
            ) : (
              <ArrowUp size={16} strokeWidth={1.5} aria-hidden />
            )}
          </button>
        </div>
      </GlassPanel>

      {errore ? <p className="px-1 text-meta text-[#CE0B00]">{errore}</p> : null}
    </div>
  )
}

'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUp, Loader2, Paperclip, Sparkles } from 'lucide-react'

import { Chip } from '@/components/ui/chip'
import { GlassPanel } from '@/components/ui/glass-panel'

const SUGGERIMENTI = [
  'Cosa devo fare oggi?',
  'Quali preventivi sono fermi?',
  'Quanto ho in trattativa?',
]

type Azione = { etichetta: string; href: string }
type Scambio = { domanda: string; risposta: string; azioni: Azione[] }

/**
 * Il tuo commerciale (P13): barra della home collegata all'agente.
 * Le risposte arrivano con i pulsanti per aprire subito la schermata giusta.
 */
export function PromptBox() {
  const router = useRouter()
  const [valore, setValore] = React.useState('')
  const [inCorso, setInCorso] = React.useState(false)
  const [scambi, setScambi] = React.useState<Scambio[]>([])
  const [errore, setErrore] = React.useState<string | null>(null)

  async function chiedi(domanda: string) {
    const pulita = domanda.trim()
    if (!pulita || inCorso) return

    setInCorso(true)
    setErrore(null)
    setValore('')

    try {
      const risposta = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaggio: pulita }),
      })
      const dati = (await risposta.json()) as {
        risposta?: string
        azioni?: Azione[]
        conversazione?: string
        errore?: string
      }

      if (!risposta.ok || !dati.risposta) {
        setErrore(dati.errore ?? 'Non riesco a rispondere adesso.')
        return
      }

      // Come in Claude: il primo messaggio apre la conversazione a schermo pieno.
      if (dati.conversazione) {
        router.push(`/chat/${dati.conversazione}`)
        return
      }

      setScambi((prima) => [
        { domanda: pulita, risposta: dati.risposta!, azioni: dati.azioni ?? [] },
        ...prima,
      ])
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
              if (evento.key === 'Enter' && !evento.shiftKey) {
                evento.preventDefault()
                void chiedi(valore)
              }
            }}
            rows={1}
            placeholder="Chiedi al tuo commerciale…"
            className="min-h-[28px] w-full resize-none bg-transparent text-base text-ink placeholder:text-ink-3 focus-visible:outline-none"
          />
        </div>

        <div className="mt-2 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {SUGGERIMENTI.map((suggerimento) => (
              <button key={suggerimento} type="button" onClick={() => void chiedi(suggerimento)}>
                <Chip>{suggerimento}</Chip>
              </button>
            ))}
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill text-ink-3">
              <Paperclip size={16} strokeWidth={1.5} aria-hidden />
            </span>
          </div>
          <button
            type="button"
            aria-label="Invia"
            onClick={() => void chiedi(valore)}
            disabled={!valore.trim() || inCorso}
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

      {scambi.map((scambio) => (
        <GlassPanel key={scambio.domanda} className="p-3">
          <p className="text-meta text-ink-3">{scambio.domanda}</p>
          <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed text-ink">
            {scambio.risposta}
          </p>
          {scambio.azioni.length ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {scambio.azioni.map((azione) => (
                <Link
                  key={azione.href + azione.etichetta}
                  href={azione.href}
                  className="inline-flex h-8 items-center rounded-pill border border-line bg-surface px-3 text-meta font-medium text-ink transition hover:bg-ink/[0.03]"
                >
                  {azione.etichetta}
                </Link>
              ))}
            </div>
          ) : null}
        </GlassPanel>
      ))}
    </div>
  )
}


'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Mic, Plus, Sparkles, Upload, X } from 'lucide-react'

import { salvaRichiestaManuale } from '@/app/(app)/requests/azioni-manuale'

type Riga = { descrizione: string; quantita: number | null; sku?: string | null }

/**
 * P19 · «Aggiungi richiesta»: due strade, stesso risultato.
 * A mano (telefono, di persona, dettatura) o caricando un file di testo.
 */
export function AggiungiRichiesta() {
  const router = useRouter()
  const [menu, setMenu] = React.useState(false)
  const [modo, setModo] = React.useState<'manuale' | 'file' | null>(null)
  const [cliente, setCliente] = React.useState('')
  const [canale, setCanale] = React.useState<'telefono' | 'di persona' | 'altro'>('telefono')
  const [testo, setTesto] = React.useState('')
  const [righe, setRighe] = React.useState<Riga[]>([])
  const [inCorso, setInCorso] = React.useState(false)
  const [ascolto, setAscolto] = React.useState(false)
  const [errore, setErrore] = React.useState<string | null>(null)

  const riconoscimento = React.useRef<{ stop: () => void } | null>(null)

  function detta() {
    const Finestra = window as unknown as {
      SpeechRecognition?: new () => never
      webkitSpeechRecognition?: new () => never
    }
    const Motore = Finestra.SpeechRecognition ?? Finestra.webkitSpeechRecognition

    if (!Motore) {
      setErrore('La dettatura non è disponibile in questo browser.')
      return
    }
    if (ascolto) {
      riconoscimento.current?.stop()
      setAscolto(false)
      return
    }

    const motore = new Motore() as unknown as {
      lang: string
      continuous: boolean
      interimResults: boolean
      onresult: (evento: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
      onend: () => void
      start: () => void
      stop: () => void
    }
    motore.lang = 'it-IT'
    motore.continuous = true
    motore.interimResults = false
    motore.onresult = (evento) => {
      let detto = ''
      for (let i = 0; i < evento.results.length; i += 1) detto += `${evento.results[i][0].transcript} `
      setTesto((prima) => `${prima} ${detto}`.trim())
    }
    motore.onend = () => setAscolto(false)
    motore.start()
    riconoscimento.current = motore
    setAscolto(true)
  }

  async function compila() {
    if (testo.trim().length < 10) {
      setErrore('Scrivi o detta almeno una frase.')
      return
    }
    setInCorso(true)
    setErrore(null)
    try {
      const risposta = await fetch('/api/estrai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testo }),
      })
      const dati = (await risposta.json()) as { righe?: Riga[]; errore?: string }
      if (!risposta.ok) {
        setErrore(dati.errore ?? 'Non riesco a leggere il testo.')
        return
      }
      setRighe(dati.righe ?? [])
    } finally {
      setInCorso(false)
    }
  }

  async function salva() {
    setInCorso(true)
    setErrore(null)
    try {
      const esito = await salvaRichiestaManuale({
        cliente,
        canale,
        oggetto: testo.slice(0, 60),
        testo,
        righe: righe.map((riga) => ({ descrizione: riga.descrizione, quantita: riga.quantita })),
      })
      if (!esito.ok) {
        setErrore(esito.errore ?? 'Non riesco a salvare.')
        return
      }
      setModo(null)
      setTesto('')
      setRighe([])
      setCliente('')
      router.refresh()
    } finally {
      setInCorso(false)
    }
  }

  async function carica(files: FileList | null) {
    if (!files?.length) return
    setInCorso(true)
    setErrore(null)

    const letti: string[] = []
    const problemi: string[] = []

    for (const file of Array.from(files)) {
      const modulo = new FormData()
      modulo.append('file', file)

      const risposta = await fetch('/api/richieste/file', { method: 'POST', body: modulo })
      const dati = (await risposta.json()) as { testo?: string; errore?: string; letto?: boolean }

      if (!risposta.ok || !dati.letto || !dati.testo) {
        problemi.push(`${file.name}: ${dati.errore ?? 'non leggibile'}`)
        continue
      }
      letti.push(dati.testo)
    }

    setTesto((prima) => [prima, ...letti].filter(Boolean).join('\n\n'))
    if (problemi.length) setErrore(problemi.join(' · '))
    setInCorso(false)
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenu((prima) => !prima)}
        className="inline-flex h-9 items-center gap-1.5 rounded-pill bg-ink px-4 text-meta font-medium text-surface transition hover:bg-ink/90"
      >
        <Plus size={14} strokeWidth={1.5} aria-hidden /> Aggiungi richiesta
      </button>

      {menu ? (
        <div className="absolute right-0 top-11 z-30 w-[240px] rounded-card border border-line bg-surface p-1 shadow-[0_18px_50px_rgba(20,20,19,0.12)]">
          <button
            type="button"
            onClick={() => {
              setModo('file')
              setMenu(false)
            }}
            className="flex w-full items-center gap-2 rounded-input px-3 py-2 text-left text-base text-ink hover:bg-ink/[0.04]"
          >
            <Upload size={14} strokeWidth={1.5} aria-hidden /> Carica file
          </button>
          <button
            type="button"
            onClick={() => {
              setModo('manuale')
              setMenu(false)
            }}
            className="flex w-full items-center gap-2 rounded-input px-3 py-2 text-left text-base text-ink hover:bg-ink/[0.04]"
          >
            <Mic size={14} strokeWidth={1.5} aria-hidden /> Compila a mano
          </button>
        </div>
      ) : null}

      {modo ? (
        <div className="fixed inset-0 z-40 flex justify-end bg-ink/20" onClick={() => setModo(null)}>
          <aside
            className="flex h-full w-full max-w-[520px] flex-col gap-3 overflow-y-auto bg-surface p-5 shadow-[-20px_0_60px_rgba(20,20,19,0.14)]"
            onClick={(evento) => evento.stopPropagation()}
          >
            <header className="flex items-center justify-between">
              <h2 className="text-card font-medium">
                {modo === 'manuale' ? 'Richiesta a mano' : 'Carica file'}
              </h2>
              <button
                type="button"
                onClick={() => setModo(null)}
                aria-label="Chiudi"
                className="rounded-pill p-1 text-ink-3 hover:text-ink"
              >
                <X size={16} strokeWidth={1.5} aria-hidden />
              </button>
            </header>

            {modo === 'file' ? (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line bg-ink/[0.02] p-6 text-center">
                <Upload size={20} strokeWidth={1.5} className="text-ink-3" aria-hidden />
                <span className="text-base text-ink">Trascina qui i file, o clicca</span>
                <span className="text-meta text-ink-3">PDF, Excel, Word, TXT, CSV, EML</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.xlsx,.xls,.docx,.txt,.md,.csv,.eml"
                  onChange={(evento) => void carica(evento.target.files)}
                  className="hidden"
                />
              </label>
            ) : null}

            <div className="flex gap-2">
              <input
                value={cliente}
                onChange={(evento) => setCliente(evento.target.value)}
                placeholder="Cliente (facoltativo)"
                className="h-9 flex-1 rounded-input bg-ink/[0.04] px-3 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none"
              />
              <select
                value={canale}
                onChange={(evento) =>
                  setCanale(evento.target.value as 'telefono' | 'di persona' | 'altro')
                }
                className="h-9 rounded-input bg-ink/[0.04] px-2 text-meta text-ink focus-visible:outline-none"
              >
                <option value="telefono">Telefono</option>
                <option value="di persona">Di persona</option>
                <option value="altro">Altro</option>
              </select>
            </div>

            <div className="relative">
              <textarea
                value={testo}
                onChange={(evento) => setTesto(evento.target.value)}
                rows={6}
                placeholder="Scrivi o detta quello che ha chiesto: «tre finestre PVC bianco 120x140, consegna entro Natale»"
                className="w-full rounded-input bg-ink/[0.04] p-3 pr-24 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none"
              />
              <button
                type="button"
                onClick={detta}
                aria-label="Detta"
                className={`absolute bottom-2 right-2 inline-flex h-8 items-center gap-1.5 rounded-pill px-3 text-meta ${
                  ascolto ? 'bg-[#FF3B30] text-white' : 'border border-line bg-surface text-ink'
                }`}
              >
                <Mic size={13} strokeWidth={1.5} aria-hidden /> {ascolto ? 'Ferma' : 'Detta'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void compila()}
                disabled={inCorso}
                className="inline-flex h-9 items-center gap-1.5 rounded-pill border border-line bg-surface px-4 text-meta font-medium text-ink disabled:opacity-40"
              >
                {inCorso ? (
                  <Loader2 size={14} strokeWidth={1.5} className="animate-spin" aria-hidden />
                ) : (
                  <Sparkles size={14} strokeWidth={1.5} aria-hidden />
                )}
                Compila per me
              </button>
              <button
                type="button"
                onClick={() => void salva()}
                disabled={inCorso || testo.trim().length < 5}
                className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface disabled:opacity-40"
              >
                Salva richiesta
              </button>
            </div>

            {righe.length ? (
              <ul className="flex flex-col gap-2">
                {righe.map((riga, indice) => (
                  <li key={indice} className="flex items-center gap-2">
                    <input
                      value={riga.descrizione}
                      onChange={(evento) => {
                        const copia = [...righe]
                        copia[indice] = { ...riga, descrizione: evento.target.value }
                        setRighe(copia)
                      }}
                      className="h-9 min-w-0 flex-1 rounded-input bg-ink/[0.04] px-3 text-base text-ink focus-visible:outline-none"
                    />
                    <input
                      type="number"
                      value={riga.quantita ?? ''}
                      onChange={(evento) => {
                        const copia = [...righe]
                        copia[indice] = { ...riga, quantita: Number(evento.target.value) || null }
                        setRighe(copia)
                      }}
                      className="h-9 w-20 rounded-input bg-ink/[0.04] px-2 text-base text-ink focus-visible:outline-none"
                    />
                    {riga.sku ? (
                      <span className="text-meta text-ink-3">{riga.sku}</span>
                    ) : (
                      <span className="text-meta text-[#9E5C00]">da abbinare</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}

            {errore ? <p className="text-meta text-[#CE0B00]">{errore}</p> : null}
          </aside>
        </div>
      ) : null}
    </div>
  )
}

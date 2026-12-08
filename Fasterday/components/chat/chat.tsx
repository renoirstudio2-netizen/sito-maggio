'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, History, Loader2, Paperclip, Pencil, Pin, Plus, Square, Trash2 } from 'lucide-react'

import { eliminaConversazione, fissaConversazione } from '@/app/(app)/chat/actions'

export type Messaggio = {
  id: string
  role: 'utente' | 'agente'
  content: string
  strumenti?: {
    passi?: Array<{ strumento: string; esito: string }>
    conferma?: {
      strumento: string
      rischio: string
      descrizione: string
      argomenti: Record<string, unknown>
    } | null
    /** P18: liste di dati in forma tabellare (es. trattative, listino). */
    tabelle?: Array<{ titolo: string; righe: Record<string, unknown>[] }> | null
  } | null
  created_at: string
}

export type ConversazioneBreve = { id: string; title: string; pinned: boolean; updated_at: string }
type Azione = { etichetta: string; href: string }

/**
 * Chat (P18): barra fissa in basso, Invio invia e Shift+Invio va a capo,
 * Stop durante la risposta, Rigenera sull'ultima, cronologia con Cmd+K.
 */
export function Chat({
  conversazioneId,
  messaggi,
  conversazioni,
}: {
  conversazioneId: string
  messaggi: Messaggio[]
  conversazioni: ConversazioneBreve[]
}) {
  const router = useRouter()
  const [elenco, setElenco] = React.useState(messaggi)
  const [testo, setTesto] = React.useState('')
  const [inCorso, setInCorso] = React.useState(false)
  const [errore, setErrore] = React.useState<string | null>(null)
  const [azioni, setAzioni] = React.useState<Azione[]>([])
  const [cronologia, setCronologia] = React.useState(false)
  const [cerca, setCerca] = React.useState('')
  const [inFondo, setInFondo] = React.useState(true)

  const fondo = React.useRef<HTMLDivElement | null>(null)
  const area = React.useRef<HTMLTextAreaElement | null>(null)
  const abort = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    if (inFondo) fondo.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [elenco, inFondo])

  React.useEffect(() => {
    function tasto(evento: KeyboardEvent) {
      if ((evento.metaKey || evento.ctrlKey) && evento.key.toLowerCase() === 'k') {
        evento.preventDefault()
        setCronologia((prima) => !prima)
      }
    }
    window.addEventListener('keydown', tasto)
    return () => window.removeEventListener('keydown', tasto)
  }, [])

  function cresci() {
    const nodo = area.current
    if (!nodo) return
    nodo.style.height = 'auto'
    nodo.style.height = `${Math.min(nodo.scrollHeight, 192)}px`
  }

  async function invia(domanda: string, soloRigenera = false, soloRisposta = false) {
    const pulita = domanda.trim()
    if (!pulita || inCorso) return

    setErrore(null)
    setAzioni([])
    setInCorso(true)
    setTesto('')
    setInFondo(true)

    const controller = new AbortController()
    abort.current = controller

    if (!soloRigenera && !soloRisposta) {
      // Non si aggiunge se l'ultimo è già lo stesso messaggio: evita i doppi.
      const ultimo = elenco[elenco.length - 1]
      if (ultimo?.role !== 'utente' || ultimo.content !== pulita) {
        setElenco((prima) => [
          ...prima,
          { id: `l-${Date.now()}`, role: 'utente', content: pulita, created_at: '' },
        ])
      }
    }

    try {
      const risposta = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaggio: pulita,
          conversazione: conversazioneId,
          pagina: '/chat',
          soloRisposta,
        }),
        signal: controller.signal,
      })
      const dati = (await risposta.json()) as {
        risposta?: string
        azioni?: Azione[]
        passi?: Array<{ strumento: string; esito: string }>
        conferma?: Messaggio['strumenti'] extends null ? never : NonNullable<Messaggio['strumenti']>['conferma']
        tabelle?: Array<{ titolo: string; righe: Record<string, unknown>[] }>
        errore?: string
      }

      if (!risposta.ok || !dati.risposta) {
        setErrore(dati.errore ?? 'Non riesco a rispondere adesso.')
        return
      }

      setElenco((prima) => [
        ...prima,
        {
          id: `r-${Date.now()}`,
          role: 'agente',
          content: dati.risposta!,
          strumenti: {
            passi: dati.passi,
            conferma: dati.conferma ?? null,
            tabelle: dati.tabelle ?? null,
          },
          created_at: '',
        },
      ])
      setAzioni(dati.azioni ?? [])
    } catch (erroreFetch) {
      if ((erroreFetch as Error).name !== 'AbortError') setErrore('Connessione non riuscita.')
    } finally {
      abort.current = null
      setInCorso(false)
      router.refresh()
    }
  }

  async function conferma(azione: NonNullable<NonNullable<Messaggio['strumenti']>['conferma']>) {
    setInCorso(true)
    setErrore(null)
    try {
      const risposta = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaggio: 'Confermo',
          conversazione: conversazioneId,
          conferma: { strumento: azione.strumento, argomenti: azione.argomenti },
        }),
      })
      const dati = (await risposta.json()) as { risposta?: string; azioni?: Azione[]; errore?: string }
      if (!risposta.ok || !dati.risposta) {
        setErrore(dati.errore ?? 'Azione non eseguita.')
        return
      }
      setElenco((prima) => [
        ...prima,
        { id: `c-${Date.now()}`, role: 'agente', content: dati.risposta!, created_at: '' },
      ])
      setAzioni(dati.azioni ?? [])
    } finally {
      setInCorso(false)
      router.refresh()
    }
  }

  const ultimaDomanda = [...elenco].reverse().find((voce) => voce.role === 'utente')?.content ?? ''
  const visibili = conversazioni.filter((voce) =>
    voce.title.toLowerCase().includes(cerca.toLowerCase()),
  )

  // Chat appena aperta dalla home: la domanda c'è già, manca la risposta.
  // `soloRisposta` evita di duplicare il messaggio già salvato.
  const avviata = React.useRef(false)
  React.useEffect(() => {
    if (avviata.current) return
    const ultimo = elenco[elenco.length - 1]
    if (!ultimo) return
    if (ultimo.role === 'utente') {
      avviata.current = true
      void invia(ultimo.content, true, true)
    }
  }, [elenco])

  return (
    <div className="relative flex h-[calc(100dvh-0px)] flex-col">
      <header className="flex items-center justify-between gap-2 px-5 py-3 md:px-8">
        <Link href="/" className="text-meta text-ink-2">
          ← Home
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="inline-flex h-8 items-center gap-1.5 rounded-pill border border-line bg-surface px-3 text-meta text-ink"
          >
            <Plus size={14} strokeWidth={1.5} aria-hidden /> Nuova chat
          </Link>
          <button
            type="button"
            onClick={() => setCronologia((prima) => !prima)}
            aria-label="Cronologia"
            className="inline-flex h-8 items-center gap-1.5 rounded-pill border border-line bg-surface px-3 text-meta text-ink"
          >
            <History size={14} strokeWidth={1.5} aria-hidden /> Cronologia
          </button>
        </div>
      </header>

      {cronologia ? (
        <aside className="absolute right-4 top-14 z-20 w-[320px] rounded-card border border-line bg-surface p-3 shadow-[0_20px_60px_rgba(20,20,19,0.12)]">
          <input
            autoFocus
            value={cerca}
            onChange={(evento) => setCerca(evento.target.value)}
            placeholder="Cerca (⌘K)"
            className="h-9 w-full rounded-input bg-ink/[0.04] px-3 text-meta text-ink placeholder:text-ink-3 focus-visible:outline-none"
          />
          <ul className="mt-2 flex max-h-[50vh] flex-col gap-1 overflow-y-auto">
            {visibili.length === 0 ? (
              <li className="px-2 py-3 text-meta text-ink-3">Nessuna conversazione.</li>
            ) : (
              visibili.map((voce) => (
                <li key={voce.id} className="flex items-center gap-1">
                  <Link
                    href={`/chat/${voce.id}`}
                    onClick={() => setCronologia(false)}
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
                      <Pin size={13} strokeWidth={1.5} aria-hidden />
                    </button>
                  </form>
                  <form
                    action={async () => {
                      await eliminaConversazione(voce.id)
                      if (voce.id === conversazioneId) router.push('/')
                    }}
                  >
                    <button
                      type="submit"
                      aria-label="Elimina"
                      className="p-1 text-ink-3 hover:text-[#CE0B00]"
                    >
                      <Trash2 size={13} strokeWidth={1.5} aria-hidden />
                    </button>
                  </form>
                </li>
              ))
            )}
          </ul>
        </aside>
      ) : null}

      <div
        className="min-h-0 flex-1 overflow-y-auto px-5 md:px-8"
        onScroll={(evento) => {
          const nodo = evento.currentTarget
          setInFondo(nodo.scrollHeight - nodo.scrollTop - nodo.clientHeight < 120)
        }}
      >
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4 py-4">
          {elenco.length === 0 ? (
            <p className="text-base text-ink-2">
              Chiedimi qualcosa: «cosa è fermo da 5 giorni?», «sposta Rossi in negoziazione»,
              «quanto ho in trattativa?».
            </p>
          ) : null}

          {elenco.map((messaggio) => (
            <div
              key={messaggio.id}
              className={messaggio.role === 'utente' ? 'self-end' : 'self-start'}
            >
              <div
                className={`max-w-[560px] whitespace-pre-wrap rounded-card px-4 py-3 text-base leading-relaxed ${
                  messaggio.role === 'utente'
                    ? 'bg-ink text-surface'
                    : 'border border-line bg-surface text-ink'
                }`}
              >
                {messaggio.content}
              </div>

              {messaggio.strumenti?.tabelle?.length ? (
                messaggio.strumenti.tabelle.map((tabella) => (
                  <div key={tabella.titolo} className="mt-2 overflow-x-auto rounded-card border border-line bg-surface">
                    <p className="px-3 pt-2 text-meta text-ink-3">{tabella.titolo}</p>
                    <table className="w-full text-meta">
                      <thead className="bg-ink/[0.03]">
                        <tr>
                          {tabella.righe[0] ? (
                            Object.keys(tabella.righe[0]).map((colonna) => (
                              <th key={colonna} className="px-3 py-1 text-left font-medium text-ink-2">
                                {colonna.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}
                              </th>
                            ))
                          ) : (
                            <th className="px-3 py-1 text-left font-medium text-ink-2">—</th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {tabella.righe.map((riga, indice) => (
                          <tr key={indice} className="border-t border-line/60">
                            {Object.values(riga).map((cella, colonna) => (
                              <td key={colonna} className="px-3 py-1 text-ink-2">
                                {String(cella ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))
              ) : null}

              {messaggio.strumenti?.conferma ? (
                <div className="mt-2 rounded-card border border-line bg-surface p-3">
                  <p className="text-meta text-ink-2">Sto per fare questo</p>
                  <p className="mt-1 text-base text-ink">
                    {messaggio.strumenti.conferma.descrizione}
                  </p>
                  <p className="mt-1 break-words text-meta text-ink-3">
                    {JSON.stringify(messaggio.strumenti.conferma.argomenti)}
                  </p>
                  <button
                    type="button"
                    onClick={() => void conferma(messaggio.strumenti!.conferma!)}
                    disabled={inCorso}
                    className="mt-2 inline-flex h-8 items-center rounded-pill bg-ink px-3 text-meta font-medium text-surface disabled:opacity-40"
                  >
                    Conferma
                  </button>
                </div>
              ) : null}

              {messaggio.strumenti?.passi?.length ? (
                <details className="mt-2 text-meta text-ink-3">
                  <summary className="cursor-pointer">
                    {messaggio.strumenti.passi.length} passi
                  </summary>
                  <ul className="mt-1 flex flex-col gap-1">
                    {messaggio.strumenti.passi.map((passo, indice) => (
                      <li key={indice}>
                        {passo.strumento}: {passo.esito.slice(0, 120)}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          ))}

          {inCorso ? (
            <div className="flex items-center gap-2 text-meta text-ink-3">
              <Loader2 size={14} strokeWidth={1.5} className="animate-spin" aria-hidden />
              Controllo i dati…
            </div>
          ) : null}

          {azioni.length ? (
            <div className="flex flex-wrap gap-2">
              {azioni.map((azione) => (
                <Link
                  key={azione.href + azione.etichetta}
                  href={azione.href}
                  className="inline-flex h-8 items-center rounded-pill border border-line bg-surface px-3 text-meta font-medium text-ink"
                >
                  {azione.etichetta}
                </Link>
              ))}
            </div>
          ) : null}

          {errore ? <p className="text-meta text-[#CE0B00]">{errore}</p> : null}
          <div ref={fondo} />
        </div>
      </div>

      {!inFondo ? (
        <button
          type="button"
          onClick={() => fondo.current?.scrollIntoView({ behavior: 'smooth' })}
          className="absolute bottom-32 left-1/2 -translate-x-1/2 rounded-pill border border-line bg-surface px-3 py-1 text-meta text-ink shadow-sm"
        >
          <ArrowDown size={12} strokeWidth={1.5} className="mr-1 inline" aria-hidden /> Vai in fondo
        </button>
      ) : null}

      <div className="border-t border-line bg-bg px-5 pb-4 pt-3 md:px-8">
        <div className="mx-auto w-full max-w-[720px]">
          <div className="flex items-end gap-2 rounded-card border border-line bg-surface p-2">
            <label
              aria-label="Allega un file"
              className="mb-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-pill text-ink-3 hover:text-ink"
            >
              <Paperclip size={15} strokeWidth={1.5} aria-hidden />
              <input
                type="file"
                multiple
                accept=".pdf,.xlsx,.xls,.docx,.txt,.md,.csv,.eml"
                onChange={async (evento) => {
                  const files = evento.target.files
                  if (!files?.length) return
                  for (const file of Array.from(files).slice(0, 3)) {
                    const modulo = new FormData()
                    modulo.append('file', file)
                    const risposta = await fetch('/api/richieste/file', {
                      method: 'POST',
                      body: modulo,
                    })
                    const dati = (await risposta.json()) as { testo?: string; errore?: string }
                    if (dati.testo) {
                      setTesto((prima) => `${prima}\n\n[Allegato: ${file.name}]\n${dati.testo}`.trim())
                    } else {
                      setErrore(`${file.name}: ${dati.errore ?? 'non leggibile'}`)
                    }
                  }
                }}
                className="hidden"
              />
            </label>
            <textarea
              ref={area}
              value={testo}
              rows={1}
              onChange={(evento) => {
                setTesto(evento.target.value)
                cresci()
              }}
              onKeyDown={(evento) => {
                const nativo = evento.nativeEvent as KeyboardEvent
                if (evento.key === 'Enter' && !evento.shiftKey && !nativo.isComposing) {
                  evento.preventDefault()
                  void invia(testo)
                }
              }}
              placeholder="Chiedi al tuo commerciale…"
              className="max-h-[192px] min-h-[28px] w-full resize-none bg-transparent px-2 py-1 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none"
            />
            {inCorso ? (
              <button
                type="button"
                onClick={() => abort.current?.abort()}
                aria-label="Ferma"
                className="inline-flex h-9 w-9 items-center justify-center rounded-pill border border-line text-ink"
              >
                <Square size={14} strokeWidth={1.5} aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void invia(testo)}
                disabled={!testo.trim()}
                aria-label="Invia"
                className="inline-flex h-9 w-9 items-center justify-center rounded-pill bg-ink text-surface disabled:opacity-40"
              >
                <ArrowUp size={16} strokeWidth={1.5} aria-hidden />
              </button>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 text-meta text-ink-3">
            <span>Invio invia · Shift+Invio va a capo</span>
            {elenco.some((voce) => voce.role === 'agente') && !inCorso ? (
              <button
                type="button"
                onClick={() => void invia(ultimaDomanda, true)}
                className="inline-flex items-center gap-1 text-ink-2 hover:text-ink"
              >
                <Pencil size={12} strokeWidth={1.5} aria-hidden /> Rigenera
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

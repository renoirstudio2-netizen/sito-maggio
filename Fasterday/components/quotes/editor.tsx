'use client'

import * as React from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Save, Trash2 } from 'lucide-react'

import { formattaEuro } from '@/lib/format'

import { salvaDocumento, type Blocco } from '@/app/(app)/quotes/[id]/editor/actions'

export type RigaEditor = { description: string; qty: number; unitPriceCents: number }

/**
 * P23 · Editor del preventivo: l'AI genera, tu rifinisci.
 * Blocchi a sinistra, anteprima al centro, proprietà a destra.
 * Le righe di prezzo restano del motore: qui si cambia solo il contorno.
 */
export function EditorPreventivo({
  quoteId,
  blocchiIniziali,
  righe,
  totaleCents,
  cliente,
}: {
  quoteId: string
  blocchiIniziali: Blocco[]
  righe: RigaEditor[]
  totaleCents: number
  cliente: string
}) {
  const [blocchi, setBlocchi] = React.useState<Blocco[]>(blocchiIniziali)
  const [selezionato, setSelezionato] = React.useState<string | null>(blocchiIniziali[0]?.id ?? null)
  const [salvato, setSalvato] = React.useState(false)

  function aggiorna(id: string, modifiche: Partial<Blocco>) {
    setBlocchi((prima) => prima.map((voce) => (voce.id === id ? { ...voce, ...modifiche } : voce)))
    setSalvato(false)
  }

  function aggiungi(tipo: Blocco['tipo']) {
    const nuovo: Blocco = { id: `b-${Date.now()}`, tipo, titolo: tipo, testo: '', nascosto: false }
    setBlocchi((prima) => [...prima, nuovo])
    setSelezionato(nuovo.id)
    setSalvato(false)
  }

  function sposta(id: string, verso: -1 | 1) {
    setBlocchi((prima) => {
      const indice = prima.findIndex((voce) => voce.id === id)
      const dove = indice + verso
      if (indice < 0 || dove < 0 || dove >= prima.length) return prima
      const copia = [...prima]
      const [voce] = copia.splice(indice, 1)
      copia.splice(dove, 0, voce)
      return copia
    })
    setSalvato(false)
  }

  const attivo = blocchi.find((voce) => voce.id === selezionato) ?? null
  const visibili = blocchi.filter((voce) => !voce.nascosto)

  return (
    <div className="grid gap-4 lg:grid-cols-[250px_1fr_290px]">
      <aside className="flex flex-col gap-2">
        <p className="text-meta text-ink-3">Livelli</p>
        <ul className="flex flex-col gap-1">
          {blocchi.map((blocco) => (
            <li key={blocco.id} className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setSelezionato(blocco.id)}
                className={`min-w-0 flex-1 truncate rounded-input px-2 py-1.5 text-left text-meta ${
                  selezionato === blocco.id ? 'bg-ink text-surface' : 'text-ink hover:bg-ink/[0.04]'
                }`}
              >
                {blocco.titolo || blocco.tipo}
              </button>
              <button type="button" aria-label="Mostra o nascondi" onClick={() => aggiorna(blocco.id, { nascosto: !blocco.nascosto })} className="p-1 text-ink-3 hover:text-ink">
                {blocco.nascosto ? <EyeOff size={12} /> : <Eye size={12} />}
              </button>
              <button type="button" aria-label="Su" onClick={() => sposta(blocco.id, -1)} className="p-1 text-ink-3">
                <ArrowUp size={12} />
              </button>
              <button type="button" aria-label="Giù" onClick={() => sposta(blocco.id, 1)} className="p-1 text-ink-3">
                <ArrowDown size={12} />
              </button>
              <button
                type="button"
                aria-label="Elimina"
                onClick={() => {
                  setBlocchi((prima) => prima.filter((voce) => voce.id !== blocco.id))
                  setSalvato(false)
                }}
                className="p-1 text-ink-3 hover:text-[#CE0B00]"
              >
                <Trash2 size={12} />
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-1 flex flex-wrap gap-1">
          {(['testo', 'righe', 'condizioni', 'nota', 'firma'] as Blocco['tipo'][]).map((tipo) => (
            <button
              key={tipo}
              type="button"
              onClick={() => aggiungi(tipo)}
              className="inline-flex h-7 items-center gap-1 rounded-pill border border-line bg-surface px-2 text-meta text-ink"
            >
              <Plus size={11} /> {tipo}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={async () => {
            const esito = await salvaDocumento(quoteId, blocchi)
            setSalvato(esito.ok)
          }}
          className="mt-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-pill bg-ink px-4 text-meta font-medium text-surface"
        >
          <Save size={14} /> {salvato ? 'Salvato' : 'Salva'}
        </button>
      </aside>

      <div className="rounded-card border border-line bg-white p-6">
        <p className="text-meta text-ink-3">Anteprima A4</p>
        <div className="mx-auto mt-3 w-full max-w-[480px]">
          <p className="text-card font-medium">{cliente}</p>

          {visibili.map((blocco) => (
            <section key={blocco.id} className="mt-4">
              {blocco.titolo ? <p className="text-meta text-ink-3">{blocco.titolo}</p> : null}
              {blocco.tipo === 'righe' ? (
                <table className="mt-1 w-full text-meta">
                  <tbody>
                    {righe.map((riga, indice) => (
                      <tr key={indice} className="border-b border-line/60">
                        <td className="py-1">{riga.description}</td>
                        <td className="py-1 text-right tabular">{riga.qty}</td>
                        <td className="py-1 text-right tabular">
                          {formattaEuro(riga.unitPriceCents)}
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td className="pt-2 font-medium" colSpan={2}>
                        Totale
                      </td>
                      <td className="pt-2 text-right tabular font-medium">
                        {formattaEuro(totaleCents)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <p className="mt-1 whitespace-pre-wrap text-meta leading-relaxed text-ink">
                  {blocco.testo || '—'}
                </p>
              )}
            </section>
          ))}
        </div>
      </div>

      <aside className="flex flex-col gap-2">
        <p className="text-meta text-ink-3">Proprietà</p>
        {attivo ? (
          <>
            <input
              value={attivo.titolo}
              onChange={(evento) => aggiorna(attivo.id, { titolo: evento.target.value })}
              placeholder="Titolo"
              className="h-9 rounded-input bg-ink/[0.04] px-3 text-base text-ink focus-visible:outline-none"
            />
            <textarea
              value={attivo.testo}
              onChange={(evento) => aggiorna(attivo.id, { testo: evento.target.value })}
              rows={8}
              placeholder="Testo del blocco"
              className="rounded-input bg-ink/[0.04] p-3 text-base text-ink focus-visible:outline-none"
            />
          </>
        ) : (
          <p className="text-meta text-ink-3">Seleziona un blocco.</p>
        )}
      </aside>
    </div>
  )
}

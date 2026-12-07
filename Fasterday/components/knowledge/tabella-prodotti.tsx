'use client'

import * as React from 'react'
import { Check, Pencil, Search, X } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formattaEuro, formattaQuantita } from '@/lib/format'

import { aggiornaProdotto } from '@/app/(app)/knowledge/actions'

export type ProdottoMemoria = {
  id: string
  sku: string
  nome: string
  descrizione: string | null
  unita: string
  attivo: boolean
  costo: number | null
  prezzi: Array<{ id: string; prezzo: number; minQty: number }>
}

function inCentesimi(valore: string): number | null {
  const pulito = valore.replace(/[€\s]/g, '').replace(/\./g, '').replace(',', '.')
  if (!pulito) return null
  const numero = Number(pulito)
  return Number.isFinite(numero) ? Math.round(numero * 100) : null
}

const euro = (centesimi: number | null) =>
  centesimi !== null ? (centesimi / 100).toFixed(2).replace('.', ',') : ''

export function TabellaProdotti({ prodotti }: { prodotti: ProdottoMemoria[] }) {
  const [cerca, setCerca] = React.useState('')
  const [inModifica, setInModifica] = React.useState<string | null>(null)
  const [bozza, setBozza] = React.useState({ nome: '', prezzo: '', costo: '' })
  const [errore, setErrore] = React.useState<string | null>(null)
  const [attesa, avvia] = React.useTransition()

  const testo = cerca.trim().toLowerCase()
  const filtrati = testo
    ? prodotti.filter((p) =>
        `${p.nome} ${p.sku} ${p.descrizione ?? ''}`.toLowerCase().includes(testo),
      )
    : prodotti

  function apri(prodotto: ProdottoMemoria) {
    setErrore(null)
    setInModifica(prodotto.id)
    setBozza({
      nome: prodotto.nome,
      prezzo: euro(prodotto.prezzi[0]?.prezzo ?? null),
      costo: euro(prodotto.costo),
    })
  }

  function salva(prodotto: ProdottoMemoria) {
    const prezzo = inCentesimi(bozza.prezzo)
    if (prezzo === null) {
      setErrore('Il prezzo non è leggibile.')
      return
    }

    avvia(async () => {
      const esito = await aggiornaProdotto({
        id: prodotto.id,
        nome: bozza.nome,
        prezzoCents: prezzo,
        costoCents: inCentesimi(bozza.costo),
        prezzoId: prodotto.prezzi[0]?.id ?? null,
      })
      if (!esito.ok) {
        setErrore(esito.errore ?? 'Salvataggio non riuscito.')
        return
      }
      setInModifica(null)
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-[320px]">
          <Search
            size={16}
            strokeWidth={1.5}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3"
          />
          <Input
            value={cerca}
            onChange={(evento) => setCerca(evento.target.value)}
            placeholder="Cerca prodotto…"
            className="pl-9"
            aria-label="Cerca prodotti"
          />
        </div>
        <p className="text-meta text-ink-3">
          {filtrati.length} di {prodotti.length}
        </p>
      </div>

      {errore ? (
        <p className="rounded-input bg-stop/10 px-3 py-2 text-meta text-stop-ink" role="alert">
          {errore}
        </p>
      ) : null}

      <Card className="overflow-hidden p-0">
        <table className="w-full text-left">
          <thead className="border-b border-line bg-ink/[0.03] text-meta text-ink-2">
            <tr>
              <th className="px-4 py-2.5 font-medium">Codice</th>
              <th className="px-4 py-2.5 font-medium">Prodotto</th>
              <th className="px-4 py-2.5 text-right font-medium">Prezzo</th>
              <th className="px-4 py-2.5 text-right font-medium">Costo</th>
              <th className="px-4 py-2.5 text-right font-medium"> </th>
            </tr>
          </thead>
          <tbody>
            {filtrati.map((prodotto) => {
              const modifica = inModifica === prodotto.id
              return (
                <tr key={prodotto.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2.5 text-meta text-ink-3">{prodotto.sku}</td>
                  <td className="px-4 py-2.5">
                    {modifica ? (
                      <Input
                        value={bozza.nome}
                        onChange={(e) => setBozza({ ...bozza, nome: e.target.value })}
                        aria-label="Nome prodotto"
                      />
                    ) : (
                      <>
                        <p className="text-base text-ink">{prodotto.nome}</p>
                        {prodotto.descrizione ? (
                          <p className="text-meta text-ink-3">{prodotto.descrizione}</p>
                        ) : null}
                      </>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {modifica ? (
                      <Input
                        value={bozza.prezzo}
                        onChange={(e) => setBozza({ ...bozza, prezzo: e.target.value })}
                        className="h-9 text-right"
                        inputMode="decimal"
                        aria-label="Prezzo"
                      />
                    ) : (
                      <>
                        <span className="tabular text-base">
                          {prodotto.prezzi[0] ? formattaEuro(prodotto.prezzi[0].prezzo) : '—'}
                        </span>
                        {prodotto.prezzi.length > 1 ? (
                          <p className="tabular text-meta text-ink-3">
                            {prodotto.prezzi
                              .slice(1)
                              .map(
                                (voce) =>
                                  `${formattaQuantita(voce.minQty)} → ${formattaEuro(voce.prezzo)}`,
                              )
                              .join(' · ')}
                          </p>
                        ) : null}
                      </>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {modifica ? (
                      <Input
                        value={bozza.costo}
                        onChange={(e) => setBozza({ ...bozza, costo: e.target.value })}
                        className="h-9 text-right"
                        inputMode="decimal"
                        aria-label="Costo"
                      />
                    ) : (
                      <span className="tabular text-base text-ink-2">
                        {prodotto.costo !== null ? formattaEuro(prodotto.costo) : '—'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      {modifica ? (
                        <>
                          <button
                            type="button"
                            onClick={() => salva(prodotto)}
                            disabled={attesa}
                            aria-label="Salva"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-input bg-ink text-surface"
                          >
                            <Check size={16} strokeWidth={1.5} aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => setInModifica(null)}
                            aria-label="Annulla"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-input text-ink-3"
                          >
                            <X size={16} strokeWidth={1.5} aria-hidden />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => apri(prodotto)}
                          aria-label={`Modifica ${prodotto.nome}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-input text-ink-3 hover:text-ink"
                        >
                          <Pencil size={16} strokeWidth={1.5} aria-hidden />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {filtrati.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-meta text-ink-3">
                  Nessun prodotto con questa ricerca.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

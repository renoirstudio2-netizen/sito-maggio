'use client'

import * as React from 'react'
import { Play, Trash2 } from 'lucide-react'

import { Badge, type Semaforo } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Campo, Input } from '@/components/ui/input'
import { formattaEuro, formattaPuntiBase } from '@/lib/format'

import { eliminaRegola, salvaRegola, simula, type EsitoSimulazione } from '@/app/(app)/knowledge/actions'

export type RegolaView = {
  id: string
  tipo: string
  params: Record<string, unknown>
  priorita: number
  attiva: boolean
}

const ETICHETTE: Record<string, string> = {
  margin_floor: 'Margine minimo',
  volume_tier: 'Sconto quantità',
  shipping: 'Spedizione',
  customer_discount: 'Sconto cliente',
  surcharge: 'Supplemento',
  lead_time: 'Tempi di consegna',
}

const SEMAFORO: Record<string, Semaforo> = { green: 'verde', yellow: 'giallo', red: 'rosso' }

function percentuale(valore: unknown): string {
  return typeof valore === 'number' ? String(Math.round(valore / 100)) : ''
}

export function Regole({
  regole,
  prodotti,
}: {
  regole: RegolaView[]
  prodotti: Array<{ id: string; nome: string; sku: string }>
}) {
  const [errore, setErrore] = React.useState<string | null>(null)
  const [attesa, avvia] = React.useTransition()

  const [prodottoId, setProdottoId] = React.useState(prodotti[0]?.id ?? '')
  const [qty, setQty] = React.useState('10')
  const [scontoCliente, setScontoCliente] = React.useState('0')
  const [esito, setEsito] = React.useState<EsitoSimulazione | null>(null)

  function prova() {
    setErrore(null)
    setEsito(null)
    avvia(async () => {
      const risposta = await simula({
        productId: prodottoId,
        qty: Number(qty.replace(',', '.')) || 1,
        scontoClienteBps: Math.round((Number(scontoCliente.replace(',', '.')) || 0) * 100),
      })
      if (!risposta.ok || !risposta.esito) {
        setErrore(risposta.errore ?? 'Simulazione non riuscita.')
        return
      }
      setEsito(risposta.esito)
    })
  }

  function cambiaAttiva(regola: RegolaView) {
    avvia(async () => {
      const risposta = await salvaRegola({
        id: regola.id,
        tipo: regola.tipo as Parameters<typeof salvaRegola>[0]['tipo'],
        params: regola.params,
        priorita: regola.priorita,
        attiva: !regola.attiva,
      })
      if (!risposta.ok) setErrore(risposta.errore ?? 'Non riesco a salvare.')
    })
  }

  function elimina(regola: RegolaView) {
    avvia(async () => {
      const risposta = await eliminaRegola(regola.id)
      if (!risposta.ok) setErrore(risposta.errore ?? 'Non riesco a eliminare.')
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {errore ? (
        <p className="rounded-input bg-stop/10 px-3 py-2 text-meta text-stop-ink" role="alert">
          {errore}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Prova una riga</CardTitle>
          <CardDescription>
            Il simulatore usa il motore dei prezzi, non l&apos;AI: stesso input, stesso risultato.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo etichetta="Prodotto" htmlFor="sim-prodotto">
              <select
                id="sim-prodotto"
                value={prodottoId}
                onChange={(evento) => setProdottoId(evento.target.value)}
                className="h-10 rounded-input bg-ink/[0.04] px-2 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                {prodotti.map((prodotto) => (
                  <option key={prodotto.id} value={prodotto.id}>
                    {prodotto.nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etichetta="Quantità" htmlFor="sim-qty">
              <Input
                id="sim-qty"
                value={qty}
                onChange={(evento) => setQty(evento.target.value)}
                inputMode="decimal"
              />
            </Campo>
            <Campo etichetta="Sconto cliente (%)" htmlFor="sim-sconto">
              <Input
                id="sim-sconto"
                value={scontoCliente}
                onChange={(evento) => setScontoCliente(evento.target.value)}
                inputMode="decimal"
              />
            </Campo>
          </div>

          <div className="flex items-center gap-3">
            <Button caricamento={attesa} onClick={prova} disabled={!prodottoId}>
              <Play size={16} strokeWidth={1.5} aria-hidden /> Prova
            </Button>
            {esito ? <Badge semaforo={SEMAFORO[esito.trafficLight] ?? 'giallo'} /> : null}
          </div>

          {esito ? (
            <div className="rounded-input bg-ink/[0.04] p-4 text-meta text-ink-2">
              <div className="flex flex-wrap items-baseline gap-6">
                <span>
                  Unitario{' '}
                  <strong className="tabular text-base text-ink">
                    {formattaEuro(esito.unitPriceCents)}
                  </strong>
                </span>
                <span>
                  Totale riga{' '}
                  <strong className="tabular text-base text-ink">
                    {formattaEuro(esito.lineTotalCents)}
                  </strong>
                </span>
                <span>
                  Sconto{' '}
                  <strong className="tabular text-base text-ink">
                    {formattaPuntiBase(esito.scontoBps)}
                  </strong>
                </span>
                <span>
                  Margine{' '}
                  <strong className="tabular text-base text-ink">
                    {esito.margineBps !== null ? formattaPuntiBase(esito.margineBps) : '—'}
                  </strong>
                </span>
              </div>
              {esito.motivi.length > 0 ? (
                <ul className="mt-2 list-inside list-disc">
                  {esito.motivi.map((motivo) => (
                    <li key={motivo}>{motivo}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Regole attive</CardTitle>
          <CardDescription>Vanno in ordine di priorità: numero più basso, prima.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y divide-line">
          {regole.length === 0 ? (
            <p className="py-3 text-meta text-ink-3">
              Nessuna regola: il motore usa solo il listino.
            </p>
          ) : null}
          {regole.map((regola) => (
            <div key={regola.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-base font-medium text-ink">
                  {ETICHETTE[regola.tipo] ?? regola.tipo}
                </p>
                <p className="truncate text-meta text-ink-3">
                  {regola.tipo === 'margin_floor'
                    ? `minimo ${percentuale(regola.params.min_bps) || 0}%`
                    : JSON.stringify(regola.params)}
                </p>
              </div>
              <span className="text-meta text-ink-3">priorità {regola.priorita}</span>
              <button
                type="button"
                onClick={() => cambiaAttiva(regola)}
                className="rounded-pill bg-ink/[0.06] px-3 py-1 text-meta text-ink-2"
              >
                {regola.attiva ? 'attiva' : 'spenta'}
              </button>
              <button
                type="button"
                onClick={() => elimina(regola)}
                aria-label={`Elimina ${regola.tipo}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-input text-ink-3 hover:text-stop-ink"
              >
                <Trash2 size={16} strokeWidth={1.5} aria-hidden />
              </button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

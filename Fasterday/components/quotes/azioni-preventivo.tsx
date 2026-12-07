'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Check, Send } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formattaEuro, formattaPuntiBase } from '@/lib/format'

import { aggiornaRiga, cambiaStatoPreventivo } from '@/app/(app)/quotes/actions'

export type RigaView = {
  id: string
  description: string
  qty: number
  prezzo: number
  totale: number
  costo: number | null
  confidenza: number
  fonte: string
  motivi: string[]
  scontoBps: number
}

export function AzioniPreventivo({
  quoteId,
  stato,
  righe,
  totali,
}: {
  quoteId: string
  stato: string
  righe: RigaView[]
  totali: { subtotal: number; vat: number; total: number; margineBps: number | null }
}) {
  const router = useRouter()
  const [errore, setErrore] = React.useState<string | null>(null)
  const [inModifica, setInModifica] = React.useState<string | null>(null)
  const [bozza, setBozza] = React.useState({ qty: '', prezzo: '' })
  const [attesa, avvia] = React.useTransition()

  function apri(riga: RigaView) {
    setErrore(null)
    setInModifica(riga.id)
    setBozza({ qty: String(riga.qty), prezzo: (riga.prezzo / 100).toFixed(2).replace('.', ',') })
  }

  function salva(riga: RigaView) {
    const qty = Number(bozza.qty.replace(',', '.'))
    const prezzo = Math.round(Number(bozza.prezzo.replace(',', '.')) * 100)

    if (!Number.isFinite(qty) || qty <= 0) {
      setErrore('Quantità non valida.')
      return
    }
    if (!Number.isFinite(prezzo) || prezzo < 0) {
      setErrore('Prezzo non valido.')
      return
    }

    avvia(async () => {
      const esito = await aggiornaRiga({ lineId: riga.id, quoteId, qty, prezzoCents: prezzo })
      if (!esito.ok) {
        setErrore(esito.errore ?? 'Salvataggio non riuscito.')
        return
      }
      setInModifica(null)
      router.refresh()
    })
  }

  function cambia(nuovo: 'draft' | 'approved' | 'rejected') {
    setErrore(null)
    avvia(async () => {
      const esito = await cambiaStatoPreventivo(quoteId, nuovo)
      if (!esito.ok) {
        setErrore(esito.errore ?? 'Operazione non riuscita.')
        return
      }
      router.refresh()
    })
  }

  const sottoMargine = totali.margineBps !== null && totali.margineBps < 1500

  return (
    <div className="flex flex-col gap-3">
      {errore ? (
        <p className="rounded-input bg-stop/10 px-3 py-2 text-meta text-stop-ink" role="alert">
          {errore}
        </p>
      ) : null}

      <table className="w-full text-left text-meta">
        <thead className="border-b border-line text-ink-2">
          <tr>
            <th className="py-2 font-medium">Riga</th>
            <th className="py-2 text-right font-medium">Q.tà</th>
            <th className="py-2 text-right font-medium">Unitario</th>
            <th className="py-2 text-right font-medium">Totale</th>
            <th className="py-2 text-right font-medium"> </th>
          </tr>
        </thead>
        <tbody>
          {righe.map((riga) => {
            const modifica = inModifica === riga.id
            return (
              <tr key={riga.id} className="border-b border-line align-top last:border-0">
                <td className="py-2.5 pr-3">
                  <p className="text-base text-ink">{riga.description}</p>
                  <p className="text-meta text-ink-3">
                    fonte: {riga.fonte} · confidenza {Math.round(riga.confidenza * 100)}%
                    {riga.scontoBps > 0 ? ` · sconto ${formattaPuntiBase(riga.scontoBps)}` : ''}
                  </p>
                  {riga.motivi.length > 0 ? (
                    <p className="text-meta text-attenzione-ink">{riga.motivi.join(' · ')}</p>
                  ) : null}
                </td>
                <td className="py-2.5 text-right">
                  {modifica ? (
                    <Input
                      value={bozza.qty}
                      onChange={(e) => setBozza({ ...bozza, qty: e.target.value })}
                      className="h-9 w-20 text-right"
                      inputMode="decimal"
                      aria-label="Quantità"
                    />
                  ) : (
                    <span className="tabular">{riga.qty}</span>
                  )}
                </td>
                <td className="py-2.5 text-right">
                  {modifica ? (
                    <Input
                      value={bozza.prezzo}
                      onChange={(e) => setBozza({ ...bozza, prezzo: e.target.value })}
                      className="h-9 w-24 text-right"
                      inputMode="decimal"
                      aria-label="Prezzo unitario"
                    />
                  ) : (
                    <span className="tabular">{formattaEuro(riga.prezzo)}</span>
                  )}
                </td>
                <td className="tabular py-2.5 text-right text-base">{formattaEuro(riga.totale)}</td>
                <td className="py-2.5 text-right">
                  {modifica ? (
                    <button
                      type="button"
                      onClick={() => salva(riga)}
                      disabled={attesa}
                      aria-label="Salva riga"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-input bg-ink text-surface"
                    >
                      <Check size={16} strokeWidth={1.5} aria-hidden />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => apri(riga)}
                      className="text-meta text-ink-2 underline decoration-ink-3 underline-offset-2 hover:text-ink"
                    >
                      modifica
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <div className="flex flex-col gap-1 border-t border-line pt-3 text-meta">
        <div className="flex justify-between">
          <span className="text-ink-2">Imponibile</span>
          <span className="tabular">{formattaEuro(totali.subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-ink-2">IVA 22%</span>
          <span className="tabular">{formattaEuro(totali.vat)}</span>
        </div>
        <div className="flex justify-between text-base text-ink">
          <span className="font-medium">Totale</span>
          <span className="tabular font-medium">{formattaEuro(totali.total)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-ink-2">Margine</span>
          <span className={sottoMargine ? 'tabular text-stop-ink' : 'tabular'}>
            {totali.margineBps !== null ? formattaPuntiBase(totali.margineBps) : '—'}
          </span>
        </div>
        {sottoMargine ? (
          <p className="text-meta text-stop-ink">Sotto il margine minimo aziendale: non approvare.</p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          caricamento={attesa}
          onClick={() => cambia('approved')}
          disabled={stato === 'approved'}
        >
          <Send size={16} strokeWidth={1.5} aria-hidden /> Approva
        </Button>
        <Button variante="secondario" onClick={() => cambia('draft')} disabled={stato === 'draft'}>
          Salva bozza
        </Button>
        <Button variante="fantasma" onClick={() => cambia('rejected')} disabled={stato === 'rejected'}>
          Rifiuta
        </Button>
      </div>
    </div>
  )
}

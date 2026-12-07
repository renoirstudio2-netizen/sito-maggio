'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Sparkles } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { daQuanto } from '@/lib/format'

import { estraiRequest } from '@/app/(app)/requests/actions'
import { preparaPreventivo } from '@/app/(app)/quotes/actions'

export type RichiestaView = {
  id: string
  oggetto: string
  testo: string
  fonte: string
  stato: string
  ricevuta: string
  estrazione: {
    modello: string
    righe: Array<{
      description: string
      quantity: number | null
      prodotto: string | null
      sku: string | null
      confidenza: number
    }>
    mancanti: string[]
  } | null
}

export function TabellaRichieste({ richieste }: { richieste: RichiestaView[] }) {
  const router = useRouter()
  const [errore, setErrore] = React.useState<string | null>(null)
  const [inCorso, setInCorso] = React.useState<string | null>(null)

  function prepara(richiesta: RichiestaView) {
    setErrore(null)
    setInCorso(richiesta.id)
    void preparaPreventivo(richiesta.id).then((esito) => {
      setInCorso(null)
      if (!esito.ok || !esito.quoteId) {
        setErrore(esito.errore ?? 'Preventivo non creato.')
        return
      }
      router.push(`/quotes/${esito.quoteId}`)
    })
  }

  function leggi(richiesta: RichiestaView) {
    setErrore(null)
    setInCorso(richiesta.id)
    void estraiRequest(richiesta.id).then((esito) => {
      setInCorso(null)
      if (!esito.ok) {
        setErrore(esito.errore ?? 'Lettura non riuscita.')
        return
      }
      router.refresh()
    })
  }

  if (richieste.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-2 p-6">
          <p className="text-card font-medium">Nessuna richiesta</p>
          <p className="max-w-[52ch] text-meta text-ink-2">
            Inoltra una email all&apos;indirizzo dedicato, oppure carica un testo da qui: la richiesta
            diventa un&apos;opportunità e il modello la legge in pochi secondi.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {errore ? (
        <p className="rounded-input bg-stop/10 px-3 py-2 text-meta text-stop-ink" role="alert">
          {errore}
        </p>
      ) : null}

      {richieste.map((richiesta) => (
        <Card key={richiesta.id}>
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-card font-medium">{richiesta.oggetto}</p>
              <Chip tono="neutro">{richiesta.fonte}</Chip>
              <Chip tono={richiesta.estrazione ? 'ok' : 'attenzione'} punto>
                {richiesta.estrazione ? 'letta' : 'da leggere'}
              </Chip>
              <span className="text-meta text-ink-3">{daQuanto(richiesta.ricevuta)}</span>
            </div>

            <p className="line-clamp-2 text-meta text-ink-2">{richiesta.testo}</p>

            {richiesta.estrazione ? (
              <div className="rounded-input bg-ink/[0.04] p-3">
                <div className="flex flex-wrap items-baseline gap-3 text-meta text-ink-2">
                  <span>
                    Articoli <strong className="text-ink">{richiesta.estrazione.righe.length}</strong>
                  </span>
                  <span>modello {richiesta.estrazione.modello}</span>
                  {richiesta.estrazione.mancanti.length > 0 ? (
                    <span className="text-attenzione-ink">
                      mancano: {richiesta.estrazione.mancanti.slice(0, 3).join(', ')}
                    </span>
                  ) : null}
                </div>

                <ul className="mt-2 flex flex-col gap-1">
                  {richiesta.estrazione.righe.slice(0, 6).map((riga, indice) => (
                    <li key={`${riga.description}-${indice}`} className="text-meta text-ink">
                      {riga.description}
                      {riga.quantity !== null ? ` · ${riga.quantity}` : ''}
                      {riga.prodotto ? (
                        <span className="text-ink-3">
                          {' '}
                          → {riga.prodotto} ({Math.round(riga.confidenza * 100)}%)
                        </span>
                      ) : (
                        <span className="text-attenzione-ink"> → da abbinare</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variante="secondario"
                caricamento={inCorso === richiesta.id}
                onClick={() => leggi(richiesta)}
              >
                <Sparkles size={16} strokeWidth={1.5} aria-hidden />
                {richiesta.estrazione ? 'Rileggi la richiesta' : 'Leggi con l’AI'}
              </Button>
              {richiesta.estrazione ? (
                <Button onClick={() => prepara(richiesta)} disabled={inCorso === richiesta.id}>
                  Prepara preventivo
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

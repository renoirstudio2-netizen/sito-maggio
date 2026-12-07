'use client'

import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Campo, Input } from '@/components/ui/input'

import { salvaCondizioni } from '@/app/(app)/knowledge/actions'

export function Condizioni({
  iniziali,
}: {
  iniziali: { pagamento: string; validitaGiorni: string; resa: string; noteLegali: string }
}) {
  const [valori, setValori] = React.useState(iniziali)
  const [errore, setErrore] = React.useState<string | null>(null)
  const [salvato, setSalvato] = React.useState(false)
  const [attesa, avvia] = React.useTransition()

  function salva() {
    setErrore(null)
    setSalvato(false)
    avvia(async () => {
      const esito = await salvaCondizioni({
        pagamento: valori.pagamento,
        validitaGiorni: Number(valori.validitaGiorni) || 30,
        resa: valori.resa,
        noteLegali: valori.noteLegali,
      })
      if (!esito.ok) {
        setErrore(esito.errore ?? 'Salvataggio non riuscito.')
        return
      }
      setSalvato(true)
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Condizioni commerciali</CardTitle>
        <CardDescription>Finiscono in fondo a ogni preventivo, uguali per tutti.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etichetta="Termini di pagamento" htmlFor="cond-pagamento">
            <Input
              id="cond-pagamento"
              value={valori.pagamento}
              onChange={(evento) => setValori({ ...valori, pagamento: evento.target.value })}
              placeholder="Bonifico 30 giorni data fattura"
            />
          </Campo>
          <Campo etichetta="Validità preventivo (giorni)" htmlFor="cond-validita">
            <Input
              id="cond-validita"
              value={valori.validitaGiorni}
              onChange={(evento) => setValori({ ...valori, validitaGiorni: evento.target.value })}
              inputMode="numeric"
            />
          </Campo>
        </div>

        <Campo etichetta="Resa e consegna" htmlFor="cond-resa">
          <Input
            id="cond-resa"
            value={valori.resa}
            onChange={(evento) => setValori({ ...valori, resa: evento.target.value })}
            placeholder="Franco nostro stabilimento, 15 giorni lavorativi"
          />
        </Campo>

        <Campo etichetta="Note legali" htmlFor="cond-note">
          <textarea
            id="cond-note"
            value={valori.noteLegali}
            onChange={(evento) => setValori({ ...valori, noteLegali: evento.target.value })}
            rows={4}
            placeholder="Prezzi IVA esclusa. Posa esclusa salvo indicazione."
            className="w-full rounded-input bg-ink/[0.04] px-3 py-2 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          />
        </Campo>

        {errore ? (
          <p className="text-meta text-stop-ink" role="alert">
            {errore}
          </p>
        ) : null}

        <div className="flex items-center gap-3">
          <Button caricamento={attesa} onClick={salva}>
            Salva condizioni
          </Button>
          {salvato ? <span className="text-meta text-ok-ink">Condizioni salvate.</span> : null}
        </div>
      </CardContent>
    </Card>
  )
}

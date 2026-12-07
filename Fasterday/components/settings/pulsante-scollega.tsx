'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'

import { scollegaCasella } from '@/app/(app)/settings/mail/actions'

export function PulsanteScollega({ id }: { id: string }) {
  const router = useRouter()
  const [attesa, avvia] = React.useTransition()
  const [errore, setErrore] = React.useState<string | null>(null)

  return (
    <div className="flex items-center gap-2">
      {errore ? <span className="text-meta text-stop-ink">{errore}</span> : null}
      <button
        type="button"
        disabled={attesa}
        onClick={() => {
          if (!window.confirm('Scollegare questa casella? I token e i messaggi sincronizzati verranno cancellati.')) {
            return
          }
          setErrore(null)
          avvia(async () => {
            const esito = await scollegaCasella(id)
            if (!esito.ok) {
              setErrore(esito.errore ?? 'Scollegamento non riuscito.')
              return
            }
            router.refresh()
          })
        }}
        className="inline-flex h-9 items-center rounded-pill border border-line bg-surface px-3 text-meta font-medium text-stop-ink transition hover:bg-stop/10 disabled:opacity-50"
      >
        {attesa ? 'Scollego…' : 'Scollega'}
      </button>
    </div>
  )
}

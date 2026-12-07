import { NextResponse, type NextRequest } from 'next/server'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { datiPreventivo } from '@/lib/pdf/dati'
import { renderPreventivoPdf } from '@/lib/pdf/preventivo'

/** Scarica il PDF del preventivo, con il marchio dell'azienda. */
export async function GET(_richiesta: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return NextResponse.json({ errore: 'non autorizzato' }, { status: 401 })
  }

  const { id } = await params
  const dati = await datiPreventivo(id, sessione.organizzazione.id)
  if (!dati) return NextResponse.json({ errore: 'preventivo non trovato' }, { status: 404 })

  const pdf = await renderPreventivoPdf(dati)
  const nomeFile = `preventivo-${dati.numero.replace('/', '-')}.pdf`

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename="${nomeFile}"`,
      'cache-control': 'no-store',
    },
  })
}

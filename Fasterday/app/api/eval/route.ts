import { NextResponse, type NextRequest } from 'next/server'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientAdmin } from '@/lib/db/admin'
import { valutaOrganizzazione } from '@/lib/eval/valutazione'

export const maxDuration = 300
export const dynamic = 'force-dynamic'

/**
 * Esegue la valutazione di precisione (P14).
 * Si può lanciare dalla pagina /admin/eval oppure da `npm run eval`, che usa
 * il CRON_SECRET e passa l'organizzazione nell'URL.
 */
export async function POST(richiesta: NextRequest) {
  const segreto = process.env.CRON_SECRET
  const autorizzatoDaCron = Boolean(segreto) && richiesta.headers.get('authorization') === `Bearer ${segreto}`

  let organizzazioneId = richiesta.nextUrl.searchParams.get('organizzazione')

  if (!autorizzatoDaCron) {
    const sessione = await sessioneCorrente()
    if (sessione.stato !== 'ok') {
      return NextResponse.json({ errore: 'Sessione non valida' }, { status: 401 })
    }
    if (sessione.ruolo !== 'owner') {
      return NextResponse.json({ errore: 'Solo il titolare può lanciare la valutazione' }, { status: 403 })
    }
    organizzazioneId = sessione.organizzazione.id
  }

  if (!organizzazioneId) {
    return NextResponse.json({ errore: 'Organizzazione mancante' }, { status: 400 })
  }

  const report = await valutaOrganizzazione(organizzazioneId)

  const admin = clientAdmin()
  await admin.from('eval_runs').insert({
    organization_id: organizzazioneId,
    prompt_version: process.env.OPENROUTER_MODEL ?? 'v1',
    casi: report.casi,
    metriche: JSON.parse(JSON.stringify(report.metriche)),
    superate: report.superate,
  } as unknown as import('@/lib/db/types').Inserimento<'eval_runs'>)

  return NextResponse.json(report)
}

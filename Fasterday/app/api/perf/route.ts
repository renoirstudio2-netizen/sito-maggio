import { NextResponse, type NextRequest } from 'next/server'

import { riepilogoPerf, azzeraPerf } from '@/lib/perf'

export const dynamic = 'force-dynamic'

/**
 * Riepilogo delle query misurate (P16).
 * Serve a `npm run perf`: si azzera, si visitano le pagine, si legge qui.
 * Protetto dal CRON_SECRET perché mostra dove va il tempo.
 */
export async function GET(richiesta: NextRequest) {
  const segreto = process.env.CRON_SECRET
  const autorizzato = segreto && richiesta.headers.get('authorization') === `Bearer ${segreto}`

  if (!autorizzato && process.env.NODE_ENV === 'production') {
    return NextResponse.json({ errore: 'non autorizzato' }, { status: 401 })
  }

  const da = Number(richiesta.nextUrl.searchParams.get('da') ?? 0)

  if (richiesta.nextUrl.searchParams.get('azzera') === '1') {
    azzeraPerf()
    return NextResponse.json({ azzerato: true })
  }

  return NextResponse.json({ processo: process.pid, ...riepilogoPerf(da || undefined) })
}

import { NextResponse, type NextRequest } from 'next/server'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { proponiMappatura } from '@/lib/listino/importa'
import { consentito } from '@/lib/rate-limit'

export const maxDuration = 60

/** P21 · Legge un CSV/XLSX e propone la mappatura delle colonne. */
export async function POST(richiesta: NextRequest) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return NextResponse.json({ errore: 'Sessione non valida' }, { status: 401 })
  }

  if (!consentito(`listino:${sessione.utente.id}`, 10, 60_000)) {
    return NextResponse.json({ errore: 'Troppi import in un minuto.' }, { status: 429 })
  }

  const modulo = await richiesta.formData().catch(() => null)
  const file = modulo?.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ errore: 'Nessun file allegato.' }, { status: 400 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const estensione = file.name.toLowerCase().split('.').pop() ?? ''

  let righe: string[][] = []

  try {
    if (['xlsx', 'xls'].includes(estensione)) {
      const XLSX = await import('xlsx')
      const libro = XLSX.read(buffer, { type: 'buffer' })
      const foglio = libro.Sheets[libro.SheetNames[0] ?? '']
      righe = XLSX.utils.sheet_to_json<string[]>(foglio ?? {}, { header: 1, raw: false })
    } else {
      const testo = buffer.toString('utf8')
      const separatore = testo.includes(';') ? ';' : testo.includes('\t') ? '\t' : ','
      righe = testo
        .split(/\r?\n/)
        .filter((linea) => linea.trim())
        .map((linea) => linea.split(separatore).map((cella) => cella.replace(/^"|"$/g, '').trim()))
    }
  } catch (errore) {
    return NextResponse.json(
      { errore: `File non leggibile: ${errore instanceof Error ? errore.message : 'errore'}` },
      { status: 422 },
    )
  }

  if (righe.length < 2) {
    return NextResponse.json({ errore: 'Il file non contiene righe di dati.' }, { status: 422 })
  }

  const proposta = await proponiMappatura(righe)

  // Il client riceve solo le prime righe: il resto si rilegge al salvataggio.
  return NextResponse.json({
    fonte: file.name,
    intestazioni: proposta.intestazioni,
    mappatura: proposta.mappatura,
    confidenza: proposta.confidenza,
    anteprima: proposta.righe.slice(0, 8),
    totaleRighe: righe.length - 1,
  })
}

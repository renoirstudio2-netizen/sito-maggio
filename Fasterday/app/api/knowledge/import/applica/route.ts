import { NextResponse, type NextRequest } from 'next/server'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { applicaImport } from '@/lib/listino/applica'
import type { Mappatura } from '@/lib/listino/importa'

export const maxDuration = 120

/** P21 · Applica la mappatura confermata dall'utente. */
export async function POST(richiesta: NextRequest) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return NextResponse.json({ errore: 'Sessione non valida' }, { status: 401 })
  }

  const modulo = await richiesta.formData().catch(() => null)
  const file = modulo?.get('file')
  const mappaturaGrezza = modulo?.get('mappatura')

  if (!(file instanceof File) || typeof mappaturaGrezza !== 'string') {
    return NextResponse.json({ errore: 'Servono file e mappatura.' }, { status: 400 })
  }

  let mappatura: Mappatura
  try {
    mappatura = JSON.parse(mappaturaGrezza) as Mappatura
  } catch {
    return NextResponse.json({ errore: 'Mappatura non valida.' }, { status: 400 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const estensione = file.name.toLowerCase().split('.').pop() ?? ''
  let righe: string[][] = []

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

  const esito = await applicaImport({
    organizzazioneId: sessione.organizzazione.id,
    fonte: file.name,
    righe,
    mappatura,
  })

  return NextResponse.json(esito, { status: esito.ok ? 200 : 422 })
}

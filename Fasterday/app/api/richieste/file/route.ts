import { NextResponse, type NextRequest } from 'next/server'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { testoDaFile } from '@/lib/files/testo'
import { consentito } from '@/lib/rate-limit'

export const maxDuration = 60

/**
 * P19 · Caricamento file: si legge il testo, non si salva nulla.
 * Il salvataggio lo decide la persona dal pannello, dopo l'anteprima.
 */
export async function POST(richiesta: NextRequest) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return NextResponse.json({ errore: 'Sessione non valida' }, { status: 401 })
  }

  if (!consentito(`file:${sessione.utente.id}`, 20, 60_000)) {
    return NextResponse.json({ errore: 'Troppi file in un minuto.' }, { status: 429 })
  }

  const modulo = await richiesta.formData().catch(() => null)
  const file = modulo?.get('file')

  if (!(file instanceof File)) {
    return NextResponse.json({ errore: 'Nessun file allegato.' }, { status: 400 })
  }

  if (file.size > 15 * 1024 * 1024) {
    return NextResponse.json({ errore: 'File troppo grande (massimo 15 MB).' }, { status: 413 })
  }

  const esito = await testoDaFile(file.name, await file.arrayBuffer())

  if (!esito.ok) {
    return NextResponse.json({ nome: file.name, letto: false, errore: esito.errore }, { status: 422 })
  }

  return NextResponse.json({
    nome: file.name,
    letto: true,
    formato: esito.formato,
    testo: esito.testo,
  })
}

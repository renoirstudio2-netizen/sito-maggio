import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'

import { estraiRichiesta } from '@/lib/ai/extract'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { consentito } from '@/lib/rate-limit'

export const maxDuration = 60

const Corpo = z.object({ testo: z.string().trim().min(10).max(8000) })

/**
 * P19 · «Compila per me»: trasforma un testo dictato in righe strutturate.
 * Restituisce solo le righe: chi decide se salvare è la persona, nella UI.
 */
export async function POST(richiesta: NextRequest) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return NextResponse.json({ errore: 'Sessione non valida' }, { status: 401 })
  }

  if (!consentito(`estrai:${sessione.utente.id}`, 15, 60_000)) {
    return NextResponse.json({ errore: 'Troppe richieste in un minuto.' }, { status: 429 })
  }

  const corpo = Corpo.safeParse(await richiesta.json().catch(() => null))
  if (!corpo.success) {
    return NextResponse.json({ errore: 'Scrivi almeno una frase.' }, { status: 400 })
  }

  const supabase = await clientServer()
  const { data: prodotti } = await supabase
    .from('products')
    .select('id, sku, name')
    .eq('organization_id', sessione.organizzazione.id)
    .eq('active', true)
    .limit(300)

  const esito = await estraiRichiesta({
    testo: corpo.data.testo,
    prodotti: (prodotti ?? []).map((prodotto) => ({
      id: prodotto.id,
      sku: prodotto.sku,
      nome: prodotto.name,
    })),
  })

  if (!esito.ok) {
    return NextResponse.json({ errore: esito.errore }, { status: 422 })
  }

  return NextResponse.json({
    richiesta: esito.esito.estrazione.is_quote_request,
    righe: esito.esito.righe.map((riga) => ({
      descrizione: riga.description,
      quantita: riga.quantity,
      sku: riga.abbinamento.sku,
      nome: riga.abbinamento.nome,
      confidenza: riga.abbinamento.confidenza,
    })),
  })
}

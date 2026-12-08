import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'

import { rispondi } from '@/lib/agent/agente'
import { eseguiTool } from '@/lib/agent/tools'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { consentito } from '@/lib/rate-limit'

export const maxDuration = 60

const Corpo = z.object({
  messaggio: z.string().trim().min(2).max(600),
  pagina: z.string().max(120).optional(),
  entita: z.string().max(120).optional(),
  conversazione: z.string().uuid().optional(),
  conferma: z
    .object({
      strumento: z.string().min(1),
      argomenti: z.record(z.string(), z.unknown()),
    })
    .optional(),
})

/**
 * Il commerciale (P17).
 *
 * Due modi d'uso: una domanda normale (ciclo di strumenti fino a 8 passi) o la
 * conferma di un'azione che era stata solo proposta.
 */
export async function POST(richiesta: NextRequest) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return NextResponse.json({ errore: 'Sessione non valida' }, { status: 401 })
  }

  const ip = richiesta.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'locale'
  if (!consentito(`chat:${sessione.utente.id}:${ip}`, 20, 60_000)) {
    return NextResponse.json({ errore: 'Troppe domande in un minuto. Riprova tra poco.' }, { status: 429 })
  }

  const corpo = Corpo.safeParse(await richiesta.json().catch(() => null))
  if (!corpo.success) {
    return NextResponse.json({ errore: 'Scrivi una domanda.' }, { status: 400 })
  }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id
  const contesto = {
    organizzazioneId: org,
    utenteId: sessione.utente.id,
    pagina: corpo.data.pagina,
    entita: corpo.data.entita,
  }

  // Conferma di un'azione proposta: qui si scrive davvero, e si registra.
  if (corpo.data.conferma) {
    const esito = await eseguiTool(
      corpo.data.conferma.strumento,
      contesto,
      corpo.data.conferma.argomenti,
      true,
    )

    const testo =
      esito.tipo === 'eseguito'
        ? esito.esito.testo
        : esito.tipo === 'errore'
          ? `Non ho potuto eseguire: ${esito.errore}`
          : 'Serve un’altra conferma.'

    const azioni = esito.tipo === 'eseguito' ? (esito.esito.azioni ?? []) : []

    await supabase.from('chat_messages').insert([
      { organization_id: org, user_id: sessione.utente.id, role: 'utente', content: 'Confermo' },
      {
        organization_id: org,
        user_id: sessione.utente.id,
        role: 'agente',
        content: testo,
        strumenti: { conferma: corpo.data.conferma, esito: testo },
      },
    ] as unknown as Array<import('@/lib/db/types').Inserimento<'chat_messages'>>)

    return NextResponse.json({ risposta: testo, azioni, passi: [], conferma: null })
  }

  const { data: storia } = await supabase
    .from('chat_messages')
    .select('role, content')
    .eq('organization_id', org)
    .eq('user_id', sessione.utente.id)
    .order('created_at', { ascending: false })
    .limit(6)

  const esito = await rispondi({
    domanda: corpo.data.messaggio,
    contesto,
    storia: (storia ?? []).reverse().map((voce) => ({
      ruolo: voce.role === 'utente' ? ('utente' as const) : ('agente' as const),
      testo: voce.content,
    })),
  })

  await supabase.from('chat_messages').insert([
    {
      organization_id: org,
      user_id: sessione.utente.id,
      role: 'utente',
      content: corpo.data.messaggio,
    },
    {
      organization_id: org,
      user_id: sessione.utente.id,
      role: 'agente',
      content: esito.testo,
      strumenti: { passi: esito.passi, conferma: esito.conferma },
    },
  ] as unknown as Array<import('@/lib/db/types').Inserimento<'chat_messages'>>)

  return NextResponse.json({
    risposta: esito.testo,
    azioni: esito.azioni,
    passi: esito.passi,
    conferma: esito.conferma,
  })
}

import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'

import { chiediJson } from '@/lib/ai/openrouter'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { eseguiStrumento, type Strumento, type Azione } from '@/lib/agente/strumenti'
import { clientServer } from '@/lib/db/server'
import { consentito } from '@/lib/rate-limit'

export const maxDuration = 45

const Corpo = z.object({
  messaggio: z.string().trim().min(2).max(500),
})

const STRUMENTI: Strumento[] = [
  'search_opportunities',
  'get_quote',
  'list_stale_quotes',
  'customer_summary',
  'pipeline_stats',
  'draft_followup',
]

/**
 * L'agente commerciale (P13).
 * Un giro solo: capisce quale strumento serve, lo esegue, poi scrive la
 * risposta con i dati veri. Non inventa numeri e non manda email.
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

  const domanda = corpo.data.messaggio
  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: storia } = await supabase
    .from('chat_messages')
    .select('role, content')
    .eq('organization_id', org)
    .eq('user_id', sessione.utente.id)
    .order('created_at', { ascending: false })
    .limit(6)

  const contesto = (storia ?? [])
    .reverse()
    .map((voce) => `${voce.role === 'utente' ? 'Utente' : 'Agente'}: ${voce.content}`)
    .join('\n')

  const intento = await chiediJson({
    sistema:
      'Sei il router di un assistente commerciale. Scegli UNO strumento tra: ' +
      STRUMENTI.join(', ') +
      '. Rispondi SOLO con JSON: {"strumento": string, "argomenti": {"testo"?: string, "cliente"?: string, "id"?: string}}.',
    utente: [contesto, `Domanda: ${domanda}`].filter(Boolean).join('\n'),
    compito: 'classify',
    maxTokens: 400,
  })

  let strumento: Strumento = 'pipeline_stats'
  let argomenti: Record<string, unknown> = {}

  if (intento.ok) {
    try {
      const letto = JSON.parse(intento.testo) as { strumento?: string; argomenti?: unknown }
      if (letto.strumento && STRUMENTI.includes(letto.strumento as Strumento)) {
        strumento = letto.strumento as Strumento
      }
      if (letto.argomenti && typeof letto.argomenti === 'object') {
        argomenti = letto.argomenti as Record<string, unknown>
      }
    } catch {
      // intento illeggibile: si risponde con i numeri della pipeline
    }
  }

  const esito = await eseguiStrumento(org, strumento, argomenti)

  const risposta = await chiediJson({
    sistema:
      'Sei il commerciale di un\'azienda italiana. Rispondi in italiano, massimo 90 parole, ' +
      'con tono diretto e concreto. Usa SOLO i dati forniti: se un dato manca dillo, non inventarlo. ' +
      'Cita gli importi in euro. Rispondi SOLO con JSON: {"risposta": string}.',
    utente: `Domanda: ${domanda}\nDati: ${JSON.stringify(esito.dati)}`,
    compito: 'agent',
    maxTokens: 1500,
  })

  let testo = ''
  if (risposta.ok) {
    try {
      const letto = JSON.parse(risposta.testo) as { risposta?: unknown }
      testo = typeof letto.risposta === 'string' ? letto.risposta.trim() : ''
    } catch {
      testo = ''
    }
  }
  if (!testo) testo = 'Non ho trovato il dato che cercavi. Prova a chiedermelo in un altro modo.'

  const azioni: Azione[] = esito.azioni

  const righe = [
    { organization_id: org, user_id: sessione.utente.id, role: 'utente', content: domanda },
    {
      organization_id: org,
      user_id: sessione.utente.id,
      role: 'agente',
      content: testo,
      strumenti: [{ strumento, argomenti, azioni }],
    },
  ] as unknown as Array<import('@/lib/db/types').Inserimento<'chat_messages'>>

  await supabase.from('chat_messages').insert(righe)

  return NextResponse.json({ risposta: testo, azioni, strumento })
}

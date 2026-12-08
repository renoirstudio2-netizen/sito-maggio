import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { consentito } from '@/lib/rate-limit'

export const maxDuration = 20

const Corpo = z.object({
  messaggio: z.string().trim().min(1).max(600),
  allegati: z
    .array(z.object({ nome: z.string().max(120), testo: z.string().max(8000) }))
    .max(3)
    .optional(),
})

/**
 * Apre una conversazione e salva subito il messaggio.
 *
 * Serve a non perdere il primo messaggio: la home naviga qui, la chat si apre
 * già con la domanda scritta e poi l'agente risponde (con calma) dentro /chat.
 */
export async function POST(richiesta: NextRequest) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return NextResponse.json({ errore: 'Sessione non valida' }, { status: 401 })
  }

  if (!consentito(`chat-nuova:${sessione.utente.id}`, 20, 60_000)) {
    return NextResponse.json({ errore: 'Troppe chat in un minuto.' }, { status: 429 })
  }

  const corpo = Corpo.safeParse(await richiesta.json().catch(() => null))
  if (!corpo.success) {
    return NextResponse.json({ errore: 'Scrivi un messaggio.' }, { status: 400 })
  }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  // Gli allegati diventano testo nella domanda: nessun file resta in giro.
  const allegati = corpo.data.allegati ?? []
  const contenuto = [
    corpo.data.messaggio,
    ...allegati.map((allegato) => `\n\n[Allegato: ${allegato.nome}]\n${allegato.testo}`),
  ].join('')

  const { data: conversazione, error } = await supabase
    .from('conversations')
    .insert({
      organization_id: org,
      user_id: sessione.utente.id,
      title: corpo.data.messaggio.slice(0, 60),
    })
    .select('id')
    .single()

  if (error || !conversazione) {
    return NextResponse.json({ errore: error?.message ?? 'Chat non creata.' }, { status: 500 })
  }

  await supabase.from('chat_messages').insert({
    organization_id: org,
    user_id: sessione.utente.id,
    role: 'utente',
    content: contenuto,
    conversation_id: conversazione.id,
  } as unknown as import('@/lib/db/types').Inserimento<'chat_messages'>)

  return NextResponse.json({ conversazione: conversazione.id })
}

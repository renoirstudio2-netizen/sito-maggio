import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { Chat, type ConversazioneBreve, type Messaggio } from '@/components/chat/chat'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export const metadata: Metadata = { title: 'Chat · Fasterday' }

export default async function PaginaChat({ params }: { params: Promise<{ id: string }> }) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const { id } = await params
  const supabase = await clientServer()

  const { data: conversazione } = await supabase
    .from('conversations')
    .select('id, title')
    .eq('id', id)
    .eq('user_id', sessione.utente.id)
    .maybeSingle()

  if (!conversazione) notFound()

  const [{ data: messaggi }, { data: elenco }] = await Promise.all([
    supabase
      .from('chat_messages')
      .select('id, role, content, strumenti, created_at')
      .eq('conversation_id', id)
      .order('created_at')
      .limit(200),
    supabase
      .from('conversations')
      .select('id, title, pinned, updated_at')
      .eq('user_id', sessione.utente.id)
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(50),
  ])

  let elencoMessaggi = messaggi ?? []

  /*
   * Le chat vecchie nascono prima della colonna conversation_id: i messaggi
   * hanno l'id a null. Se la conversazione risulta vuota si recuperano
   * quelli dell'utente scritti nel giro di 5 minuti da quando la chat esiste.
   */
  if (elencoMessaggi.length === 0 && conversazione) {
    const { data: orari } = await supabase
      .from('conversations')
      .select('created_at, updated_at')
      .eq('id', id)
      .maybeSingle()

    if (orari) {
      const inizio = new Date(new Date(orari.created_at).getTime() - 5 * 60_000).toISOString()
      const fine = new Date(new Date(orari.updated_at).getTime() + 5 * 60_000).toISOString()

      const { data: recuperati } = await supabase
        .from('chat_messages')
        .select('id, role, content, strumenti, created_at')
        .eq('user_id', sessione.utente.id)
        .is('conversation_id', null)
        .gte('created_at', inizio)
        .lte('created_at', fine)
        .order('created_at')
        .limit(50)

      elencoMessaggi = recuperati ?? []
    }
  }

  return (
    <Chat
      conversazioneId={id}
      messaggi={(messaggi ?? []) as unknown as Messaggio[]}
      conversazioni={(elenco ?? []) as ConversazioneBreve[]}
    />
  )
}

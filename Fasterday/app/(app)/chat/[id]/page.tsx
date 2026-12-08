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

  return (
    <Chat
      conversazioneId={id}
      messaggi={(messaggi ?? []) as unknown as Messaggio[]}
      conversazioni={(elenco ?? []) as ConversazioneBreve[]}
    />
  )
}

'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export async function rinominaConversazione(id: string, titolo: string) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false }

  const supabase = await clientServer()
  await supabase
    .from('conversations')
    .update({ title: titolo.slice(0, 120) || 'Senza titolo' })
    .eq('id', id)
    .eq('user_id', sessione.utente.id)

  revalidatePath('/chat')
  return { ok: true }
}

export async function eliminaConversazione(id: string) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false }

  const supabase = await clientServer()
  await supabase.from('conversations').delete().eq('id', id).eq('user_id', sessione.utente.id)

  revalidatePath('/chat')
  return { ok: true }
}

export async function fissaConversazione(id: string, fissata: boolean) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false }

  const supabase = await clientServer()
  await supabase
    .from('conversations')
    .update({ pinned: fissata })
    .eq('id', id)
    .eq('user_id', sessione.utente.id)

  revalidatePath('/chat')
  return { ok: true }
}

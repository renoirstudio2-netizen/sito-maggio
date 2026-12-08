'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { generaTreLivelli } from '@/lib/preventivi/tre-livelli'

/** P25 · Genera Base / Consigliata / Premium per un preventivo. */
export async function generaOpzioni(quoteId: string): Promise<{ ok: boolean; quante: number; errore?: string }> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, quante: 0, errore: 'Sessione non valida.' }

  const opzioni = await generaTreLivelli(sessione.organizzazione.id, quoteId)

  revalidatePath(`/quotes/${quoteId}`)
  return {
    ok: opzioni.length > 1,
    quante: opzioni.length,
    errore: opzioni.length > 1 ? undefined : 'Il catalogo non offre alternative valide.',
  }
}

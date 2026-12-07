import { NextResponse, type NextRequest } from 'next/server'

import { cifraToken, decifraToken } from '@/lib/crypto'
import { clientAdmin } from '@/lib/db/admin'
import type { TokenMail } from '@/lib/mail/connector'
import { creaConnettore } from '@/lib/mail/factory'
import { portaSupabase } from '@/lib/mail/porta-supabase'
import { sincronizza } from '@/lib/mail/sincronizza'

/**
 * Cron di sincronizzazione: per ogni casella attiva scarica solo i messaggi
 * nuovi dal cursore, classifica e crea le richieste. Non copia la casella.
 *
 * Va protetto con CRON_SECRET: Vercel manda `Authorization: Bearer <secret>`
 * se la variabile esiste. Senza secret (in locale) accetta solo da localhost.
 */
/**
 * Impostazioni della funzione: 60 secondi è il massimo concesso sull'hosting
 * attuale, e bastano perché il giro è limitato a poche mail.
 */
export const maxDuration = 60
export const dynamic = 'force-dynamic'

export async function GET(richiesta: NextRequest) {
  return esegui(richiesta)
}

/**
 * pg_net (Supabase) chiama in POST: stessa logica, così il cron ogni 2 minuti
 * non prende 405.
 */
export async function POST(richiesta: NextRequest) {
  return esegui(richiesta)
}

async function esegui(richiesta: NextRequest) {
  const segreto = process.env.CRON_SECRET
  const autorizzazione = richiesta.headers.get('authorization')

  if (segreto) {
    if (autorizzazione !== `Bearer ${segreto}`) {
      return NextResponse.json({ errore: 'non autorizzato' }, { status: 401 })
    }
  } else if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ errore: 'CRON_SECRET non configurato' }, { status: 503 })
  }

  const admin = clientAdmin()

  const { data: caselle } = await admin
    .from('mail_accounts')
    .select('id, organization_id, provider, email, tokens_encrypted, status')
    .eq('status', 'active')
    .limit(20)

  const risultati: Array<Record<string, unknown>> = []

  for (const casella of caselle ?? []) {
    try {
      const token = decifraToken<TokenMail>(casella.tokens_encrypted)
      const connettore = creaConnettore(casella.provider, token, casella.email)

      const esito = await sincronizza({
        connettore,
        porta: portaSupabase(admin, casella.id, casella.organization_id),
        // Poche mail per giro e tempo limitato: la funzione non viene uccisa a metà.
        limiteMessaggi: 6,
        budgetMs: 40_000,
      })

      // Il refresh token può essere cambiato durante la chiamata: si risalva cifrato.
      const aggiornato = connettore.tokenAggiornato
      if (aggiornato && JSON.stringify(aggiornato) !== JSON.stringify(token)) {
        await admin
          .from('mail_accounts')
          .update({ tokens_encrypted: cifraToken(aggiornato as unknown as Record<string, unknown>) })
          .eq('id', casella.id)
      }

      risultati.push({
        email: casella.email,
        letti: esito.letti,
        richieste: esito.richieste,
        risposte: esito.risposte,
        scartati: esito.scartati,
      })
    } catch (errore) {
      const messaggio = errore instanceof Error ? errore.message : 'errore sconosciuto'
      await admin.from('mail_accounts').update({ status: 'errore' }).eq('id', casella.id)
      risultati.push({ email: casella.email, errore: messaggio })
    }
  }

  return NextResponse.json({ caselle: caselle?.length ?? 0, risultati })
}

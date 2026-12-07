import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { cifraToken, decifraToken } from '@/lib/crypto'
import { clientServer } from '@/lib/db/server'
import { scambiaCodice as scambiaGoogle } from '@/lib/mail/google'
import { scambiaCodice as scambiaMicrosoft } from '@/lib/mail/microsoft'

/**
 * Ritorno dal consenso del provider.
 * 1. verifica lo `state` contro il cookie; 2. scambia il codice;
 * 3. cifra i token (AES-GCM) e salva la casella; 4. torna alla pagina Caselle.
 */
export async function GET(
  richiesta: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params
  const parametri = richiesta.nextUrl.searchParams
  const codice = parametri.get('code')
  const state = parametri.get('state')
  const negato = parametri.get('error')

  const torna = (valori: Record<string, string>) => {
    const url = new URL('/settings/mail', richiesta.url)
    for (const [chiave, valore] of Object.entries(valori)) url.searchParams.set(chiave, valore)
    const risposta = NextResponse.redirect(url)
    risposta.cookies.delete('mail_oauth_state')
    return risposta
  }

  if (negato) return torna({ errore: `accesso negato dal provider (${negato})` })
  if (!codice || !state) return torna({ errore: 'risposta incompleta dal provider' })

  const memoria = await cookies()
  const atteso = memoria.get('mail_oauth_state')?.value
  if (!atteso || atteso !== state) return torna({ errore: 'state non valido: riprova il collegamento' })

  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return torna({ errore: 'sessione scaduta: accedi di nuovo' })

  let token: { email: string } & Record<string, unknown>
  try {
    token = provider === 'google' ? await scambiaGoogle(codice) : await scambiaMicrosoft(codice)
  } catch (errore) {
    return torna({ errore: errore instanceof Error ? errore.message : 'scambio del codice fallito' })
  }

  if (!token.email) return torna({ errore: 'il provider non ha restituito un indirizzo email' })

  const supabase = await clientServer()
  const providerTipo = provider === 'google' ? 'gmail' : 'graph'

  const { error } = await supabase.from('mail_accounts').upsert(
    {
      organization_id: sessione.organizzazione.id,
      user_id: sessione.utente.id,
      provider: providerTipo,
      email: token.email,
      tokens_encrypted: cifraToken(token as unknown as Record<string, unknown>),
      scopes: [],
      status: 'active',
    },
    { onConflict: 'organization_id,user_id,email' },
  )

  if (error) return torna({ errore: `casella non salvata: ${error.message}` })

  return torna({ collegata: token.email })
}

/** Rilegge i token di un account (solo server): usato dal cron di sincronizzazione. */
export function leggiToken(tokensEncrypted: string) {
  return decifraToken(tokensEncrypted)
}

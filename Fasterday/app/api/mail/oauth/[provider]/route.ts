import { randomUUID } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { urlAutorizzazione as google } from '@/lib/mail/google'
import { urlAutorizzazione as microsoft } from '@/lib/mail/microsoft'

/**
 * Avvio del collegamento di una casella.
 * Lo `state` è casuale, legato all'utente e salvato in un cookie httpOnly:
 * al ritorno confrontiamo i due, così nessuno può infilare un codice altrui.
 */
export async function GET(
  richiesta: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params
  const sessione = await sessioneCorrente()

  if (sessione.stato !== 'ok') {
    return NextResponse.redirect(new URL('/login?da=%2Fsettings%2Fmail', richiesta.url))
  }

  const state = `${sessione.utente.id}.${provider}.${randomUUID()}`

  let destinazione: string
  try {
    destinazione =
      provider === 'google' ? google(state) : provider === 'microsoft' ? microsoft(state) : ''
  } catch (errore) {
    const url = new URL('/settings/mail', richiesta.url)
    url.searchParams.set('errore', errore instanceof Error ? errore.message : 'configurazione')
    return NextResponse.redirect(url)
  }

  if (!destinazione) {
    const url = new URL('/settings/mail', richiesta.url)
    url.searchParams.set('errore', `provider non supportato: ${provider}`)
    return NextResponse.redirect(url)
  }

  const risposta = NextResponse.redirect(destinazione)
  risposta.cookies.set('mail_oauth_state', state, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  })
  return risposta
}

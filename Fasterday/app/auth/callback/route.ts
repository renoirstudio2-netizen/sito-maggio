import { NextResponse, type NextRequest } from 'next/server'

import { clientServer } from '@/lib/db/server'

/**
 * Ritorno dai link email (magic link). Il flusso principale resta il codice
 * a 6 cifre digitato in /login; qui gestiamo anche il link, per sicurezza.
 */
export async function GET(richiesta: NextRequest) {
  const parametri = richiesta.nextUrl.searchParams
  const codice = parametri.get('code')
  const destinazione = parametri.get('da') ?? '/'

  if (!codice) {
    return NextResponse.redirect(new URL('/login', richiesta.url))
  }

  const supabase = await clientServer()
  const { error } = await supabase.auth.exchangeCodeForSession(codice)

  if (error) {
    const errore = new URL('/login', richiesta.url)
    errore.searchParams.set('errore', 'link')
    return NextResponse.redirect(errore)
  }

  return NextResponse.redirect(new URL(destinazione, richiesta.url))
}

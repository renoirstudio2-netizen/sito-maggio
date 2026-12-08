import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

/** Rotte raggiungibili senza sessione. */
const PUBBLICHE = ['/login', '/auth', '/r', '/q', '/api/cron', '/api/perf', '/privacy', '/termini']

export async function middleware(richiesta: NextRequest) {
  let risposta = NextResponse.next({ request: richiesta })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chiave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !chiave) {
    // Senza configurazione non si può verificare la sessione: si lascia passare
    // e le pagine protette reindirizzano da sole.
    return risposta
  }

  const percorso = richiesta.nextUrl.pathname
  const pubblica = PUBBLICHE.some((p) => percorso === p || percorso.startsWith(`${p}/`))
  const haSessione = richiesta.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-') && cookie.name.includes('auth-token'))

  // Senza cookie di sessione non si chiama Supabase: si reindirizza subito.
  if (!haSessione) {
    if (pubblica) return risposta
    // Le API rispondono 401, non una pagina di login: chi chiama si aspetta JSON.
    if (percorso.startsWith('/api/')) {
      return NextResponse.json({ errore: 'non autorizzato' }, { status: 401 })
    }
    const destinazione = richiesta.nextUrl.clone()
    destinazione.pathname = '/login'
    destinazione.searchParams.set('da', percorso)
    return NextResponse.redirect(destinazione)
  }

  const supabase = createServerClient(url, chiave, {
    cookies: {
      getAll: () => richiesta.cookies.getAll(),
      setAll: (daScrivere) => {
        for (const { name, value } of daScrivere) {
          richiesta.cookies.set(name, value)
        }
        risposta = NextResponse.next({ request: richiesta })
      },
    },
  })

  const claims = (await supabase.auth.getClaims()).data?.claims

  if (!claims) {
    if (pubblica) return risposta
    const destinazione = richiesta.nextUrl.clone()
    destinazione.pathname = '/login'
    destinazione.searchParams.set('da', percorso)
    return NextResponse.redirect(destinazione)
  }

  if (percorso === '/login') {
    const destinazione = richiesta.nextUrl.clone()
    destinazione.pathname = '/'
    destinazione.search = ''
    return NextResponse.redirect(destinazione)
  }

  return risposta
}

export const config = {
  matcher: [
    /*
     * Tutto tranne gli asset statici e le immagini: quelli non hanno bisogno
     * di sessione e rallenterebbero solo il rendering.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|woff2|ico|txt)$).*)',
  ],
}

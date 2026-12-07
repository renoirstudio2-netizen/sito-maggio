import { NextResponse, type NextRequest } from 'next/server'

import { clientServer } from '@/lib/db/server'

/** Uscita: chiude la sessione e torna al login. */
export async function POST(richiesta: NextRequest) {
  const supabase = await clientServer()
  await supabase.auth.signOut()
  return NextResponse.redirect(new URL('/login', richiesta.url), { status: 303 })
}

import { NextResponse, type NextRequest } from 'next/server'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

/**
 * Esportazione dei dati di un cliente (P15): tutto ciò che lo riguarda, in JSON.
 * Serve a rispondere a una richiesta di accesso senza cercare in mezzo mondo.
 */
export async function GET(
  _richiesta: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return NextResponse.json({ errore: 'Sessione non valida' }, { status: 401 })
  }

  const { id } = await params
  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: cliente } = await supabase
    .from('customers')
    .select('*')
    .eq('organization_id', org)
    .eq('id', id)
    .maybeSingle()

  if (!cliente) {
    return NextResponse.json({ errore: 'Cliente non trovato' }, { status: 404 })
  }

  const [richieste, opportunita, preventivi] = await Promise.all([
    supabase.from('requests').select('*').eq('organization_id', org).eq('customer_id', id),
    supabase.from('opportunities').select('*').eq('organization_id', org).eq('customer_id', id),
    supabase.from('quotes').select('*').eq('organization_id', org).in(
      'opportunity_id',
      (await supabase.from('opportunities').select('id').eq('organization_id', org).eq('customer_id', id)).data?.map((voce) => voce.id) ?? [],
    ),
  ])

  const corpo = {
    esportatoIl: new Date().toISOString(),
    cliente,
    richieste: richieste.data ?? [],
    opportunita: opportunita.data ?? [],
    preventivi: preventivi.data ?? [],
  }

  return new NextResponse(JSON.stringify(corpo, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="cliente-${id}.json"`,
    },
  })
}

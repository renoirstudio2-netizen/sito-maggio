import { clientServer } from '@/lib/db/server'
import type { DatiPdf } from './preventivo'

/** Raccoglie tutto ciò che serve al PDF (e alla bozza email) per un preventivo. */
export async function datiPreventivo(quoteId: string, organizzazioneId: string): Promise<DatiPdf | null> {
  const supabase = await clientServer()

  const { data: preventivo } = await supabase
    .from('quotes')
    .select('id, version, valid_until, subtotal_cents, vat_cents, total_cents, opportunity_id')
    .eq('id', quoteId)
    .eq('organization_id', organizzazioneId)
    .maybeSingle()

  if (!preventivo) return null

  const [{ data: organizzazione }, { data: righe }, { data: opportunita }, { data: condizioni }] =
    await Promise.all([
      supabase
        .from('organizations')
        .select('name, logo_url, reply_email')
        .eq('id', organizzazioneId)
        .maybeSingle(),
      supabase
        .from('quote_lines')
        .select('description, qty, unit_price_cents, line_total_cents, position')
        .eq('quote_id', quoteId)
        .order('position'),
      supabase
        .from('opportunities')
        .select('customer_id')
        .eq('id', preventivo.opportunity_id)
        .maybeSingle(),
      supabase
        .from('commercial_terms')
        .select('payment_terms, delivery_terms, notes_legal')
        .eq('organization_id', organizzazioneId)
        .maybeSingle(),
    ])

  const { data: cliente } = opportunita?.customer_id
    ? await supabase
        .from('customers')
        .select('name, email')
        .eq('id', opportunita.customer_id)
        .maybeSingle()
    : { data: null }

  return {
    azienda: {
      nome: organizzazione?.name ?? 'Fasterday',
      logoUrl: organizzazione?.logo_url ?? null,
      email: organizzazione?.reply_email ?? null,
    },
    numero: `${new Date().getFullYear()}/${preventivo.version}`,
    data: new Date().toLocaleDateString('it-IT'),
    validoFino: preventivo.valid_until
      ? new Date(preventivo.valid_until).toLocaleDateString('it-IT')
      : null,
    cliente: { nome: cliente?.name ?? 'Cliente', email: cliente?.email ?? null },
    righe: (righe ?? []).map((riga) => ({
      descrizione: riga.description,
      qty: Number(riga.qty),
      unitario: riga.unit_price_cents,
      totale: riga.line_total_cents,
    })),
    totali: {
      imponibile: preventivo.subtotal_cents,
      iva: preventivo.vat_cents,
      totale: preventivo.total_cents,
    },
    condizioni: {
      pagamento: condizioni?.payment_terms ?? null,
      resa: condizioni?.delivery_terms ?? null,
      note: condizioni?.notes_legal ?? null,
    },
  }
}

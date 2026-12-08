import { randomBytes } from 'node:crypto'

import { clientAdmin } from '@/lib/db/admin'

export type PreventivoPubblico = {
  token: string
  linkId: string
  organizzazione: { nome: string; logoUrl: string | null }
  preventivo: { id: string; versione: number; totaleCents: number; validoFino: string | null; stato: string }
  righe: Array<{ descrizione: string; quantita: number; totaleCents: number }>
  opzioni: Array<{ livello: string; nome: string; perche: string; totaleCents: number }>
  evento: { accettato: boolean; modificato: boolean; nome: string | null; testo: string | null }
}

/**
 * P26 · Preventivo vivo.
 *
 * Token lungo e non indovinabile, scadenza pari alla validità del preventivo.
 * Si carica con la chiave di servizio perché il cliente non ha sessione: il
 * filtro è il token, e la risposta pubblica non contiene mai costi o margini.
 */
export async function creaLinkPubblico(dati: {
  organizzazioneId: string
  quoteId: string
  validoFino?: string | null
}): Promise<{ ok: true; token: string; url: string } | { ok: false; errore: string }> {
  const admin = clientAdmin()

  const { data: esistente } = await admin
    .from('public_quote_links')
    .select('token, revoked_at')
    .eq('quote_id', dati.quoteId)
    .eq('organization_id', dati.organizzazioneId)
    .is('revoked_at', null)
    .maybeSingle()

  if (esistente?.token) {
    return { ok: true, token: esistente.token, url: `/q/${esistente.token}` }
  }

  const token = randomBytes(24).toString('base64url')

  const { error } = await admin.from('public_quote_links').insert({
    organization_id: dati.organizzazioneId,
    quote_id: dati.quoteId,
    token,
    expires_at: dati.validoFino ? new Date(dati.validoFino).toISOString() : null,
  })

  if (error) return { ok: false, errore: error.message }

  return { ok: true, token, url: `/q/${token}` }
}

export async function caricaDaToken(
  token: string,
  registraApertura = false,
): Promise<PreventivoPubblico | null> {
  const admin = clientAdmin()

  const { data: link } = await admin
    .from('public_quote_links')
    .select('id, organization_id, quote_id, expires_at, revoked_at')
    .eq('token', token)
    .maybeSingle()

  if (!link || link.revoked_at) return null
  if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) return null

  const [{ data: preventivo }, { data: organizzazione }, { data: righe }, { data: opzioni }, { data: eventi }] =
    await Promise.all([
      admin
        .from('quotes')
        .select('id, version, total_cents, valid_until, status')
        .eq('id', link.quote_id)
        .maybeSingle(),
      admin
        .from('organizations')
        .select('name, logo_url')
        .eq('id', link.organization_id)
        .maybeSingle(),
      admin
        .from('quote_lines')
        .select('description, qty, line_total_cents')
        .eq('quote_id', link.quote_id)
        .order('position'),
      admin
        .from('quote_options')
        .select('livello, nome, perche, total_cents')
        .eq('quote_id', link.quote_id)
        .eq('attiva', true),
      admin
        .from('public_quote_events')
        .select('tipo, nome, testo, created_at')
        .eq('link_id', link.id)
        .order('created_at', { ascending: false })
        .limit(20),
    ])

  if (!preventivo) return null

  if (registraApertura) {
    await admin.from('public_quote_events').insert({
      organization_id: link.organization_id,
      link_id: link.id,
      tipo: 'apertura',
    })
  }

  const accettazione = (eventi ?? []).find((evento) => evento.tipo === 'accettazione')
  const modifica = (eventi ?? []).find((evento) => evento.tipo === 'richiesta_modifica')

  return {
    token,
    linkId: link.id,
    organizzazione: { nome: organizzazione?.name ?? 'Azienda', logoUrl: organizzazione?.logo_url ?? null },
    preventivo: {
      id: preventivo.id,
      versione: preventivo.version,
      totaleCents: preventivo.total_cents,
      validoFino: preventivo.valid_until,
      stato: preventivo.status,
    },
    righe: (righe ?? []).map((riga) => ({
      descrizione: riga.description,
      quantita: Number(riga.qty),
      totaleCents: riga.line_total_cents,
    })),
    opzioni: (opzioni ?? []).map((opzione) => ({
      livello: opzione.livello,
      nome: opzione.nome,
      perche: opzione.perche,
      totaleCents: opzione.total_cents,
    })),
    evento: {
      accettato: Boolean(accettazione),
      modificato: Boolean(modifica),
      nome: accettazione?.nome ?? null,
      testo: modifica?.testo ?? null,
    },
  }
}

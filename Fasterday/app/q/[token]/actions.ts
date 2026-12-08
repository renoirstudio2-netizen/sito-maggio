'use server'

import { revalidatePath } from 'next/cache'

import { clientAdmin } from '@/lib/db/admin'
import { caricaDaToken } from '@/lib/preventivo-vivo/link'
import { consentito } from '@/lib/rate-limit'

export type Risultato = { ok: boolean; errore?: string }

/**
 * P26 · Il cliente accetta o chiede una modifica dalla pagina pubblica.
 * Non c'è sessione: si passa dal token, che è l'unica chiave. L'accettazione
 * sposta l'opportunità in «Vinta» e prepara la bozza di conferma d'ordine.
 */
export async function accettaPreventivo(dati: {
  token: string
  nome: string
  opzione?: string
}): Promise<Risultato> {
  const nome = dati.nome.trim().slice(0, 120)
  if (nome.length < 2) return { ok: false, errore: 'Scrivi chi conferma.' }

  if (!consentito(`accetta:${dati.token}`, 5, 60_000)) {
    return { ok: false, errore: 'Troppi tentativi: riprova tra un minuto.' }
  }

  const pubblico = await caricaDaToken(dati.token)
  if (!pubblico) return { ok: false, errore: 'Link non valido o scaduto.' }

  const admin = clientAdmin()

  await admin.from('public_quote_events').insert({
    organization_id: await organizzazioneDelLink(pubblico.linkId),
    link_id: pubblico.linkId,
    tipo: 'accettazione',
    opzione: dati.opzione ?? 'base',
    nome,
  })

  const { data: preventivo } = await admin
    .from('quotes')
    .select('id, opportunity_id, version, total_cents, organization_id')
    .eq('id', pubblico.preventivo.id)
    .maybeSingle()

  if (!preventivo) return { ok: false, errore: 'Preventivo non trovato.' }

  await admin.from('quotes').update({ status: 'accepted' }).eq('id', preventivo.id)

  if (preventivo.opportunity_id) {
    await admin.from('opportunities').update({ stage: 'won' }).eq('id', preventivo.opportunity_id)

    const { data: opportunita } = await admin
      .from('opportunities')
      .select('customer_id')
      .eq('id', preventivo.opportunity_id)
      .maybeSingle()

    await admin.from('email_drafts').insert({
      organization_id: preventivo.organization_id,
      quote_id: preventivo.id,
      subject: `Conferma d'ordine — preventivo v${preventivo.version}`,
      body:
        `Buongiorno,\n\nconfermiamo l'ordine secondo il preventivo v${preventivo.version} ` +
        `(accettato da ${nome}).\n\nRestiamo a disposizione per la pianificazione della consegna.`,
      status: 'draft',
    })

    await admin.from('audit_log').insert({
      organization_id: preventivo.organization_id,
      action: 'preventivo_accettato_dal_cliente',
      entity: 'quotes',
      entity_id: preventivo.id,
      diff: { nome, opzione: dati.opzione ?? 'base', opportunita: opportunita?.customer_id ?? null },
    })
  }

  revalidatePath(`/q/${dati.token}`)
  return { ok: true }
}

export async function chiediModifica(dati: { token: string; testo: string }): Promise<Risultato> {
  const testo = dati.testo.trim().slice(0, 2000)
  if (testo.length < 5) return { ok: false, errore: 'Scrivi cosa vuoi cambiare.' }

  if (!consentito(`modifica:${dati.token}`, 5, 60_000)) {
    return { ok: false, errore: 'Troppi tentativi: riprova tra un minuto.' }
  }

  const pubblico = await caricaDaToken(dati.token)
  if (!pubblico) return { ok: false, errore: 'Link non valido o scaduto.' }

  const admin = clientAdmin()
  const organizzazioneId = await organizzazioneDelLink(pubblico.linkId)

  await admin.from('public_quote_events').insert({
    organization_id: organizzazioneId,
    link_id: pubblico.linkId,
    tipo: 'richiesta_modifica',
    testo,
  })

  const { data: preventivo } = await admin
    .from('quotes')
    .select('id, opportunity_id, organization_id')
    .eq('id', pubblico.preventivo.id)
    .maybeSingle()

  if (preventivo?.opportunity_id) {
    await admin.from('opportunities').update({ stage: 'negotiation' }).eq('id', preventivo.opportunity_id)

    await admin.from('audit_log').insert({
      organization_id: preventivo.organization_id,
      action: 'modifica_richiesta_dal_cliente',
      entity: 'quotes',
      entity_id: preventivo.id,
      diff: { testo },
    })
  }

  revalidatePath(`/q/${dati.token}`)
  return { ok: true }
}

async function organizzazioneDelLink(linkId: string): Promise<string> {
  const admin = clientAdmin()
  const { data } = await admin
    .from('public_quote_links')
    .select('organization_id')
    .eq('id', linkId)
    .maybeSingle()
  return data?.organization_id ?? ''
}

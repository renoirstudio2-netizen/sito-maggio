import { clientAdmin } from '@/lib/db/admin'
import { impostazioniOrganizzazione } from '@/lib/settings/org'

import { classificaRisposta, fasePerIntento } from './classifica-risposta'

export type EsitoMovimento = {
  spostata: boolean
  fase: string | null
  motivo: string
  confidenza: number
  proposta: boolean
}

/**
 * P20 · Muove la trattativa leggendo la risposta del cliente.
 *
 * Regola: si sposta solo se la confidenza supera la soglia e se quella fase è
 * impostata su «automatico». Altrimenti resta una proposta da confermare.
 * Ogni mossa lascia una riga in `opportunity_moves`: badge e Annulla vivono lì.
 */
export async function valutaRispostaCliente(dati: {
  organizzazioneId: string
  opportunitaId: string
  testo: string
  fonte: string
}): Promise<EsitoMovimento> {
  const admin = clientAdmin()

  const { data: opportunita } = await admin
    .from('opportunities')
    .select('id, stage')
    .eq('id', dati.opportunitaId)
    .eq('organization_id', dati.organizzazioneId)
    .maybeSingle()

  if (!opportunita) {
    return { spostata: false, fase: null, motivo: 'Trattativa non trovata.', confidenza: 0, proposta: false }
  }

  const classificazione = await classificaRisposta(dati.testo)
  const fase = fasePerIntento(classificazione.intento)

  if (!fase) {
    return {
      spostata: false,
      fase: null,
      motivo: `Nessuna fase per «${classificazione.intento}».`,
      confidenza: classificazione.confidenza,
      proposta: false,
    }
  }

  if (fase === opportunita.stage) {
    return {
      spostata: false,
      fase,
      motivo: 'La trattativa è già in quella fase.',
      confidenza: classificazione.confidenza,
      proposta: false,
    }
  }

  const impostazioni = await impostazioniOrganizzazione(dati.organizzazioneId)
  const modalita = await modalitaFase(dati.organizzazioneId, fase)
  const soglia = await sogliaConfidenza(dati.organizzazioneId, impostazioni)

  const abbastanzaSicuro = classificazione.confidenza >= soglia
  const esegui = abbastanzaSicuro && modalita === 'automatico'

  await admin.from('opportunity_moves').insert({
    organization_id: dati.organizzazioneId,
    opportunity_id: opportunita.id,
    da_stage: opportunita.stage,
    a_stage: fase,
    motivo: classificazione.frase || classificazione.intento,
    fonte: dati.fonte,
    confidenza: classificazione.confidenza,
    automatico: esegui,
    annullata: !esegui,
  })

  if (esegui) {
    await admin.from('opportunities').update({ stage: fase }).eq('id', opportunita.id)
    await admin.from('audit_log').insert({
      organization_id: dati.organizzazioneId,
      action: 'trattativa_mossa_da_fasterday',
      entity: 'opportunities',
      entity_id: opportunita.id,
      diff: {
        da: opportunita.stage,
        a: fase,
        intento: classificazione.intento,
        confidenza: classificazione.confidenza,
      },
    })
  }

  return {
    spostata: esegui,
    fase,
    motivo: classificazione.frase || classificazione.intento,
    confidenza: classificazione.confidenza,
    proposta: !esegui,
  }
}

/** Annulla uno spostamento automatico: si torna alla fase di prima. */
export async function annullaSpostamento(organizzazioneId: string, moveId: string) {
  const admin = clientAdmin()

  const { data: mossa } = await admin
    .from('opportunity_moves')
    .select('id, opportunity_id, da_stage, annullata')
    .eq('id', moveId)
    .eq('organization_id', organizzazioneId)
    .maybeSingle()

  if (!mossa || mossa.annullata) return { ok: false }

  if (mossa.da_stage) {
    await admin
      .from('opportunities')
      .update({ stage: mossa.da_stage })
      .eq('id', mossa.opportunity_id)
  }

  await admin.from('opportunity_moves').update({ annullata: true }).eq('id', moveId)
  await admin.from('audit_log').insert({
    organization_id: organizzazioneId,
    action: 'spostamento_annullato',
    entity: 'opportunities',
    entity_id: mossa.opportunity_id,
    diff: { move: moveId, tornato_a: mossa.da_stage },
  })

  return { ok: true }
}

async function modalitaFase(
  organizzazioneId: string,
  fase: string,
): Promise<'automatico' | 'suggerisci'> {
  const admin = clientAdmin()
  const { data } = await admin
    .from('settings')
    .select('stage_automation')
    .eq('organization_id', organizzazioneId)
    .maybeSingle()

  const mappa = (data?.stage_automation ?? {}) as Record<string, string>
  return mappa[fase] === 'automatico' ? 'automatico' : 'suggerisci'
}

async function sogliaConfidenza(
  organizzazioneId: string,
  _impostazioni: unknown,
): Promise<number> {
  const admin = clientAdmin()
  const { data } = await admin
    .from('settings')
    .select('confidence_threshold')
    .eq('organization_id', organizzazioneId)
    .maybeSingle()

  const valore = Number(data?.confidence_threshold ?? 0.85)
  return Number.isFinite(valore) ? valore : 0.85
}

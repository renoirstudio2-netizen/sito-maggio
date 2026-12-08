import { clientAdmin } from '@/lib/db/admin'

export type PropostaAppresa = {
  id: string
  tipo: 'regola' | 'stile' | 'listino'
  descrizione: string
  occorrenze: number
  esempi: Array<{ prima: string; dopo: string }>
}

/**
 * P28 · Impara dalle correzioni.
 * Raggruppa le correzioni ripetute (stessa modifica almeno 3 volte) e crea una
 * proposta. Non applica nulla; una proposta rifiutata non torna per 30 giorni.
 */
export async function generaProposteDaCorrezioni(organizzazioneId: string): Promise<number> {
  const admin = clientAdmin()

  const { data: correzioni } = await admin
    .from('correction_events')
    .select('campo, prima, dopo')
    .eq('organization_id', organizzazioneId)
    .order('created_at', { ascending: false })
    .limit(500)

  const gruppi = new Map<string, { prima: string; dopo: string; campo: string; quanti: number }>()

  for (const correzione of correzioni ?? []) {
    const chiave = `${correzione.campo}::${correzione.dopo ?? ''}`.toLowerCase()
    const attuale = gruppi.get(chiave) ?? {
      prima: correzione.prima ?? '',
      dopo: correzione.dopo ?? '',
      campo: correzione.campo ?? 'valore',
      quanti: 0,
    }
    attuale.quanti += 1
    gruppi.set(chiave, attuale)
  }

  let create = 0

  for (const [chiave, gruppo] of gruppi) {
    if (gruppo.quanti < 3) continue

    const { data: esistenti } = await admin
      .from('learning_proposals')
      .select('id, stato, snooze_until, payload')
      .eq('organization_id', organizzazioneId)
      .limit(200)

    const stessa = (esistenti ?? []).find(
      (voce) => (voce.payload as { chiave?: string } | null)?.chiave === chiave,
    )

    if (stessa) {
      if (stessa.stato === 'accettata') continue
      if (
        stessa.stato === 'rifiutata' &&
        (!stessa.snooze_until || new Date(stessa.snooze_until).getTime() > Date.now())
      ) {
        continue
      }
    }

    await admin.from('learning_proposals').insert({
      organization_id: organizzazioneId,
      tipo: 'stile',
      descrizione: `Cambi spesso «${gruppo.campo}» in «${gruppo.dopo}» (${gruppo.quanti} volte): lo imposto come preferenza?`,
      payload: { campo: gruppo.campo, valore: gruppo.dopo, chiave } as never,
      esempi: [{ prima: gruppo.prima, dopo: gruppo.dopo }] as never,
      occorrenze: gruppo.quanti,
      stato: 'proposta',
    })
    create += 1
  }

  return create
}

/** Registra una correzione dell'utente (prima → dopo). */
export async function registraCorrezione(dati: {
  organizzazioneId: string
  utenteId: string | null
  entita: string
  entitaId: string | null
  campo: string
  prima: string
  dopo: string
}) {
  if (dati.prima === dati.dopo) return

  const admin = clientAdmin()
  await admin.from('correction_events').insert({
    organization_id: dati.organizzazioneId,
    user_id: dati.utenteId,
    entita: dati.entita,
    entita_id: dati.entitaId,
    campo: dati.campo,
    prima: dati.prima.slice(0, 500),
    dopo: dati.dopo.slice(0, 500),
  })
}

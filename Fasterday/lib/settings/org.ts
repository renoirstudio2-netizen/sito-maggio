import { clientAdmin } from '@/lib/db/admin'

export type ImpostazioniOrg = {
  /** Follow-up automatici attivi (solo orario lavorativo, lun-ven). */
  autopilotFollowup: boolean
  /** Giorni dopo l'invio in cui preparare il richiamo. */
  giorniFollowup: number[]
  orario: { inizio: string; fine: string; giorni: number[] }
  /** Ritenzione dei dati in mesi; null = per sempre. */
  ritenzioneMesi: number | null
}

const PREDEFINITE: ImpostazioniOrg = {
  autopilotFollowup: false,
  giorniFollowup: [3, 7],
  orario: { inizio: '09:00', fine: '18:00', giorni: [1, 2, 3, 4, 5] },
  ritenzioneMesi: null,
}

type Grezzo = {
  autopilot?: Record<string, unknown>
  followup_days?: number[] | null
  business_hours?: { start?: string; end?: string; days?: number[] } | null
  retention_months?: number | null
}

/**
 * Impostazioni dell'organizzazione, con valori sensati se la riga non c'è.
 * Il cron lavora senza utente: serve la chiave di servizio.
 */
export async function impostazioniOrganizzazione(organizzazioneId: string): Promise<ImpostazioniOrg> {
  const admin = clientAdmin()
  const { data } = await admin
    .from('settings')
    .select('autopilot, followup_days, business_hours')
    .eq('organization_id', organizzazioneId)
    .maybeSingle()

  if (!data) return PREDEFINITE

  const grezzo = data as Grezzo
  const giorni = (grezzo.followup_days ?? PREDEFINITE.giorniFollowup)
    .filter((giorno) => Number.isFinite(giorno) && giorno > 0 && giorno <= 60)
    .sort((a, b) => a - b)

  return {
    autopilotFollowup: Boolean(grezzo.autopilot?.followup),
    giorniFollowup: giorni.length ? giorni : PREDEFINITE.giorniFollowup,
    orario: {
      inizio: grezzo.business_hours?.start ?? PREDEFINITE.orario.inizio,
      fine: grezzo.business_hours?.end ?? PREDEFINITE.orario.fine,
      giorni: grezzo.business_hours?.days ?? PREDEFINITE.orario.giorni,
    },
    ritenzioneMesi: grezzo.retention_months ?? null,
  }
}

/** Orario di lavoro italiano: il follow-up automatico parte solo qui dentro. */
export function inOrarioLavorativo(adesso: Date, orario: ImpostazioniOrg['orario']): boolean {
  const roma = new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(adesso)

  const ora = Number(roma.find((parte) => parte.type === 'hour')?.value ?? '0')
  const minuto = Number(roma.find((parte) => parte.type === 'minute')?.value ?? '0')
  const giorno = roma.find((parte) => parte.type === 'weekday')?.value ?? ''

  const mappa: Record<string, number> = { lun: 1, mar: 2, mer: 3, gio: 4, ven: 5, sab: 6, dom: 7 }
  const numeroGiorno = mappa[giorno.toLowerCase().slice(0, 3)] ?? 1

  const [inizioOra, inizioMinuto] = orario.inizio.split(':').map(Number)
  const [fineOra, fineMinuto] = orario.fine.split(':').map(Number)

  const minutiAdesso = ora * 60 + minuto
  return (
    orario.giorni.includes(numeroGiorno) &&
    minutiAdesso >= inizioOra * 60 + inizioMinuto &&
    minutiAdesso <= fineOra * 60 + fineMinuto
  )
}

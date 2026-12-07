import { normalizza } from '@/lib/ai/abbinamento'
import { estraiRichiesta } from '@/lib/ai/extract'
import { calcolaPreventivo, type Regola, type VocePrezzo } from '@/lib/pricing/engine'
import { clientAdmin } from '@/lib/db/admin'

export type AspettativeCaso = {
  righe?: Array<{ descrizione: string; quantita?: number; sku?: string; prezzoCents?: number }>
}

export type ReportEval = {
  casi: number
  righeAttese: number
  righeTrovate: number
  abbinamentiAttesi: number
  abbinamentiCorretti: number
  righeVerdi: number
  prezziEsatti: number
  falsiVerdi: number
  semaforiGestiti: number
  metriche: { campi: number; abbinamento: number; prezzoEsatto: number; falsiVerdiPct: number }
  superate: boolean
  dettagli: Array<{ caso: string; problema: string }>
}

/** Soglie di rilascio decise nel piano: sotto queste, il comando fallisce. */
export const SOGLIE = { falsiVerdiPct: 0.01, abbinamento: 0.95, prezzoEsatto: 1 }

/**
 * Esegue l'intera pipeline (estrazione → abbinamento → prezzi → semaforo) sui
 * casi scritti a mano e misura quanto ci prende. È il cancello prima di un
 * rilascio: i prezzi restano quelli del motore, mai dell'AI.
 */
export async function valutaOrganizzazione(organizzazioneId: string): Promise<ReportEval> {
  const admin = clientAdmin()

  const [{ data: casi }, { data: prodotti }, { data: prezzi }, { data: regole }] = await Promise.all([
    admin.from('eval_cases').select('id, input, expected').eq('organization_id', organizzazioneId),
    admin
      .from('products')
      .select('id, sku, name, active, attributes')
      .eq('organization_id', organizzazioneId),
    admin
      .from('price_entries')
      .select('id, product_id, unit_price_cents, min_qty, valid_from, valid_to')
      .eq('organization_id', organizzazioneId),
    admin
      .from('pricing_rules')
      .select('id, type, params, priority, active')
      .eq('organization_id', organizzazioneId),
  ])

  const catalogo = (prodotti ?? [])
    .filter((prodotto) => prodotto.active !== false)
    .map((prodotto) => ({ id: prodotto.id, sku: prodotto.sku, nome: prodotto.name }))

  const vociPrezzo: VocePrezzo[] = (prezzi ?? []).map((voce) => ({
    id: voce.id,
    productId: voce.product_id,
    unitPriceCents: voce.unit_price_cents,
    minQty: Number(voce.min_qty),
    validFrom: voce.valid_from,
    validTo: voce.valid_to,
  }))

  const regoleMotore: Regola[] = (regole ?? [])
    .filter((regola) => regola.active !== false)
    .map((regola) => ({
      id: regola.id,
      type: regola.type as Regola['type'],
      params: (regola.params ?? {}) as Record<string, unknown>,
      priority: regola.priority ?? 0,
    }))

  // Il costo, quando c'è, sta negli attributi del prodotto: senza costo il
  // motore non può calcolare il margine e il semaforo resta giallo.
  const costi: Record<string, number | undefined> = {}
  for (const prodotto of prodotti ?? []) {
    const attributi = (prodotto.attributes ?? {}) as { cost_cents?: number }
    costi[prodotto.id] = attributi.cost_cents ?? undefined
  }

  const report: ReportEval = {
    casi: 0,
    righeAttese: 0,
    righeTrovate: 0,
    abbinamentiAttesi: 0,
    abbinamentiCorretti: 0,
    righeVerdi: 0,
    prezziEsatti: 0,
    falsiVerdi: 0,
    semaforiGestiti: 0,
    metriche: { campi: 0, abbinamento: 0, prezzoEsatto: 0, falsiVerdiPct: 0 },
    superate: false,
    dettagli: [],
  }

  for (const caso of casi ?? []) {
    report.casi += 1
    const input = (caso.input ?? {}) as { testo?: string }
    const attese = ((caso.expected ?? {}) as AspettativeCaso).righe ?? []
    report.righeAttese += attese.length

    const esito = await estraiRichiesta({ testo: input.testo ?? '', prodotti: catalogo })
    if (!esito.ok) {
      report.dettagli.push({ caso: caso.id, problema: `estrazione fallita: ${esito.errore}` })
      continue
    }

    const righe = esito.esito.righe
    report.righeTrovate += righe.length

    // Campi: quante righe attese hanno una descrizione corrispondente.
    let righeCorrette = 0
    for (const attesa of attese) {
      const trovata = righe.find((riga) =>
        normalizza(riga.description).includes(normalizza(attesa.descrizione)),
      )
      if (!trovata) {
        report.dettagli.push({ caso: caso.id, problema: `riga mancante: ${attesa.descrizione}` })
        continue
      }
      righeCorrette += 1

      if (attesa.quantita !== undefined && Number(trovata.quantity ?? 0) !== attesa.quantita) {
        report.dettagli.push({
          caso: caso.id,
          problema: `quantità ${trovata.quantity} invece di ${attesa.quantita} (${attesa.descrizione})`,
        })
      }

      if (attesa.sku) {
        report.abbinamentiAttesi += 1
        if (trovata.abbinamento.sku === attesa.sku) report.abbinamentiCorretti += 1
        else
          report.dettagli.push({
            caso: caso.id,
            problema: `abbinato ${trovata.abbinamento.sku ?? 'niente'} invece di ${attesa.sku}`,
          })
      }
    }

    report.metriche.campi += attese.length ? righeCorrette / attese.length : 0

    const preventivo = calcolaPreventivo({
      righe: righe.map((riga) => ({
        productId: riga.abbinamento.productId,
        description: riga.description,
        qty: riga.quantity ?? 1,
        confidence: riga.abbinamento.confidenza,
        qtyEsplicita: riga.quantity !== null,
      })),
      listino: vociPrezzo,
      regole: regoleMotore,
      costi,
    })

    if (preventivo.trafficLight === 'green') {
      report.righeVerdi += 1

      for (const [indice, riga] of preventivo.righe.entries()) {
        const attesa = attese[indice]
        if (attesa?.prezzoCents !== undefined) {
          if (riga.unitPriceCents === attesa.prezzoCents) report.prezziEsatti += 1
          else {
            report.falsiVerdi += 1
            report.dettagli.push({
              caso: caso.id,
              problema: `prezzo ${riga.unitPriceCents} invece di ${attesa.prezzoCents} su riga verde`,
            })
          }
        }
        if (riga.confidence < 0.9 || !riga.productId) {
          report.falsiVerdi += 1
          report.dettagli.push({ caso: caso.id, problema: 'verde con abbinamento incerto' })
        }
      }
    } else if (preventivo.trafficLight === 'yellow' || preventivo.trafficLight === 'red') {
      report.semaforiGestiti += 1
    }
  }

  const campi = report.casi ? report.metriche.campi / report.casi : 0
  const abbinamento = report.abbinamentiAttesi
    ? report.abbinamentiCorretti / report.abbinamentiAttesi
    : 1
  const prezzoEsatto = report.righeVerdi ? report.prezziEsatti / report.righeVerdi : 1
  const falsiVerdiPct = report.casi ? report.falsiVerdi / report.casi : 1

  report.metriche = { campi, abbinamento, prezzoEsatto, falsiVerdiPct }
  report.superate =
    report.casi > 0 &&
    falsiVerdiPct <= SOGLIE.falsiVerdiPct &&
    abbinamento >= SOGLIE.abbinamento &&
    prezzoEsatto >= SOGLIE.prezzoEsatto

  return report
}

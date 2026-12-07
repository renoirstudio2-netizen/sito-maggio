/**
 * Motore dei prezzi Fasterday.
 *
 * Regola numero uno del prodotto: qui non entra mai una chiamata all'LLM.
 * È una funzione pura: stessi input → stessi output. Ogni riga porta con sé
 * la fonte (voce di listino e regole applicate) e il margine.
 * Tutti gli importi sono centesimi interi.
 */

export type TipoRegola =
  | 'customer_discount'
  | 'volume_tier'
  | 'shipping'
  | 'lead_time'
  | 'surcharge'
  | 'margin_floor'

export type Regola = {
  id: string
  type: TipoRegola
  params: Record<string, unknown>
  priority: number
  active?: boolean
}

export type VocePrezzo = {
  id: string
  productId: string
  unitPriceCents: number
  minQty: number
  validFrom?: string | null
  validTo?: string | null
}

export type RigaIngresso = {
  productId: string | null
  description: string
  qty: number
  /** 0..1: quanto è sicuro l'abbinamento al catalogo. */
  confidence: number
  /** true se la quantità era scritta nella richiesta, false se dedotta. */
  qtyEsplicita: boolean
  /** Prezzo fissato a mano dall'utente: vince su qualsiasi regola. */
  prezzoBloccatoCents?: number
}

export type ClienteIngresso = {
  id: string
  scontoBps?: number
}

export type IngressoMotore = {
  righe: RigaIngresso[]
  listino: VocePrezzo[]
  regole: Regola[]
  cliente?: ClienteIngresso
  /** productId → costo unitario in centesimi. */
  costi: Record<string, number | undefined>
  ivaBps?: number
  oggi?: Date
}

export type RigaCalcolata = {
  description: string
  productId: string | null
  qty: number
  unitPriceCents: number
  lineTotalCents: number
  costCents: number | null
  margineBps: number | null
  scontoBps: number
  source: { priceEntryId: string | null; ruleIds: string[] }
  confidence: number
  problemi: string[]
}

export type Semaforo = 'green' | 'yellow' | 'red'

export type EsitoPreventivo = {
  righe: RigaCalcolata[]
  subtotalCents: number
  shippingCents: number
  vatCents: number
  totalCents: number
  margineBps: number | null
  margineMinimoBps: number
  trafficLight: Semaforo
  motivi: string[]
  domandaSuggerita: string | null
}

const IVA_PREDEFINITA_BPS = 2200

function numero(valore: unknown, predefinito = 0): number {
  if (typeof valore === 'number' && Number.isFinite(valore)) return valore
  if (typeof valore === 'string' && valore.trim() !== '') {
    const letto = Number(valore.replace(',', '.'))
    if (Number.isFinite(letto)) return letto
  }
  return predefinito
}

function regoleAttive(regole: Regola[]): Regola[] {
  return regole.filter((regola) => regola.active !== false).sort((a, b) => a.priority - b.priority)
}

function primaRegola(regole: Regola[], tipo: TipoRegola): Regola | undefined {
  return regole.find((regola) => regola.type === tipo)
}

/** Sceglie la voce di listino: la soglia più alta applicabile, valida oggi. */
export function scegliVocePrezzo(
  listino: VocePrezzo[],
  productId: string,
  qty: number,
  oggi: Date,
): VocePrezzo | null {
  const valida = (voce: VocePrezzo) => {
    const da = voce.validFrom ? new Date(voce.validFrom) : null
    const a = voce.validTo ? new Date(voce.validTo) : null
    if (da && da.getTime() > oggi.getTime()) return false
    if (a && a.getTime() < oggi.getTime()) return false
    return true
  }

  const candidate = listino
    .filter((voce) => voce.productId === productId && voce.minQty <= qty && valida(voce))
    .sort((a, b) => b.minQty - a.minQty || b.unitPriceCents - a.unitPriceCents)

  return candidate[0] ?? null
}

/** Sconto del cliente: dal dato del cliente o dalla regola customer_discount. */
export function scontoClienteBps(
  regole: Regola[],
  cliente: ClienteIngresso | undefined,
): { bps: number; regolaId: string | null } {
  if (cliente?.scontoBps && cliente.scontoBps > 0) {
    return { bps: Math.round(cliente.scontoBps), regolaId: null }
  }

  const regola = primaRegola(regole, 'customer_discount')
  if (!regola || !cliente) return { bps: 0, regolaId: null }

  const perCliente = (regola.params.by_customer ?? {}) as Record<string, unknown>
  const specifico = numero(perCliente[cliente.id], 0)
  const predefinito = numero(regola.params.default_bps, 0)

  return { bps: Math.round(specifico > 0 ? specifico : predefinito), regolaId: regola.id }
}

/** Sconto quantità: lo scaglione più alto con min_qty <= qty. */
export function scontoVolumeBps(
  regole: Regola[],
  qty: number,
): { bps: number; regolaId: string | null } {
  const regola = primaRegola(regole, 'volume_tier')
  if (!regola) return { bps: 0, regolaId: null }

  const scaglioni = (Array.isArray(regola.params.tiers) ? regola.params.tiers : []) as Array<{
    min_qty?: unknown
    discount_bps?: unknown
  }>

  const applicabili = scaglioni
    .map((scaglione) => ({
      minQty: numero(scaglione.min_qty, 1),
      bps: numero(scaglione.discount_bps, 0),
    }))
    .filter((scaglione) => scaglione.minQty <= qty)
    .sort((a, b) => b.minQty - a.minQty)

  const scelto = applicabili[0]
  return { bps: scelto ? Math.round(scelto.bps) : 0, regolaId: scelto ? regola.id : null }
}

/** Supplementi: punti base sul totale riga. */
export function supplementoBps(regole: Regola[]): { bps: number; regolaId: string | null } {
  const regola = primaRegola(regole, 'surcharge')
  if (!regola) return { bps: 0, regolaId: null }
  return { bps: Math.round(numero(regola.params.bps, 0)), regolaId: regola.id }
}

/** Spedizione: importo base, azzerata sopra la soglia. */
export function calcolaSpedizione(
  regole: Regola[],
  subtotalCents: number,
): { cents: number; regolaId: string | null } {
  const regola = primaRegola(regole, 'shipping')
  if (!regola) return { cents: 0, regolaId: null }

  const base = Math.max(0, Math.round(numero(regola.params.base_cents, 0)))
  const gratisOltre = Math.max(0, Math.round(numero(regola.params.free_over_cents, 0)))

  if (subtotalCents <= 0) return { cents: 0, regolaId: regola.id }
  if (gratisOltre > 0 && subtotalCents >= gratisOltre) return { cents: 0, regolaId: regola.id }
  return { cents: base, regolaId: regola.id }
}

export function margineMinimoBps(regole: Regola[]): number {
  const regola = primaRegola(regole, 'margin_floor')
  if (!regola) return 0
  return Math.max(0, Math.round(numero(regola.params.min_bps, 0)))
}

/**
 * Calcola un preventivo completo.
 * Ordine: prezzo da listino (scaglione per quantità) → sconto cliente →
 * sconto quantità → supplementi → totale riga → spedizione → IVA.
 * Il semaforo non è un'opinione: segue le tre regole del piano.
 */
export function calcolaPreventivo(ingresso: IngressoMotore): EsitoPreventivo {
  const oggi = ingresso.oggi ?? new Date()
  const regole = regoleAttive(ingresso.regole)
  const scontoCliente = scontoClienteBps(regole, ingresso.cliente)
  const supplemento = supplementoBps(regole)
  const minimo = margineMinimoBps(regole)

  const righe: RigaCalcolata[] = ingresso.righe.map((riga) => {
    const problemi: string[] = []
    const ruleIds: string[] = []
    let priceEntryId: string | null = null
    let prezzoBase: number | null = null

    if (riga.qty <= 0) problemi.push('quantità mancante')

    if (typeof riga.prezzoBloccatoCents === 'number' && riga.prezzoBloccatoCents > 0) {
      prezzoBase = Math.round(riga.prezzoBloccatoCents)
    } else if (!riga.productId) {
      problemi.push('articolo non riconosciuto')
    } else {
      const voce = scegliVocePrezzo(ingresso.listino, riga.productId, riga.qty, oggi)
      if (!voce) {
        problemi.push('prezzo non trovato a listino')
      } else {
        prezzoBase = voce.unitPriceCents
        priceEntryId = voce.id
      }
    }

    const volume = scontoVolumeBps(regole, riga.qty)
    const scontoBps = Math.min(10000, scontoCliente.bps + volume.bps)

    if (prezzoBase !== null) {
      if (scontoCliente.regolaId) ruleIds.push(scontoCliente.regolaId)
      if (volume.regolaId) ruleIds.push(volume.regolaId)
      if (supplemento.regolaId && supplemento.bps > 0) ruleIds.push(supplemento.regolaId)
    }

    const netto = Math.max(0, 10000 - scontoBps + supplemento.bps)
    const unitPriceCents = prezzoBase === null ? 0 : Math.round((prezzoBase * netto) / 10000)
    const lineTotalCents = Math.round(unitPriceCents * riga.qty)

    const costoUnitario = riga.productId ? ingresso.costi[riga.productId] : undefined
    const costCents =
      typeof costoUnitario === 'number' ? Math.round(costoUnitario * riga.qty) : null
    const margineBps =
      costCents !== null && lineTotalCents > 0
        ? Math.round(((lineTotalCents - costCents) / lineTotalCents) * 10000)
        : null

    if (riga.confidence < 0.9) problemi.push('abbinamento da confermare')
    if (!riga.qtyEsplicita) problemi.push('quantità dedotta')

    return {
      description: riga.description,
      productId: riga.productId,
      qty: riga.qty,
      unitPriceCents,
      lineTotalCents,
      costCents,
      margineBps,
      scontoBps,
      source: { priceEntryId, ruleIds },
      confidence: riga.confidence,
      problemi,
    }
  })

  const subtotalCents = righe.reduce((totale, riga) => totale + riga.lineTotalCents, 0)
  const spedizione = calcolaSpedizione(regole, subtotalCents)
  const shippingCents = spedizione.cents
  const imponibile = subtotalCents + shippingCents
  const ivaBps = ingresso.ivaBps ?? IVA_PREDEFINITA_BPS
  const vatCents = Math.round((imponibile * ivaBps) / 10000)
  const totalCents = imponibile + vatCents

  const costiNoti = righe.every((riga) => riga.costCents !== null)
  const costoTotale = costiNoti
    ? righe.reduce((totale, riga) => totale + (riga.costCents ?? 0), 0)
    : null
  const margineBps =
    costoTotale !== null && subtotalCents > 0
      ? Math.round(((subtotalCents - costoTotale) / subtotalCents) * 10000)
      : null

  const motivi: string[] = []
  const domande: string[] = []

  if (righe.length === 0) motivi.push('nessun articolo nella richiesta')

  for (const riga of righe) {
    if (riga.problemi.includes('articolo non riconosciuto')) {
      motivi.push(`«${riga.description}» non è in catalogo`)
    }
    if (riga.problemi.includes('prezzo non trovato a listino')) {
      motivi.push(`«${riga.description}» non ha un prezzo a listino`)
    }
    if (riga.problemi.includes('quantità mancante')) {
      motivi.push(`«${riga.description}» è senza quantità`)
      domande.push(`Per «${riga.description}»: quante unità ti servono?`)
    }
    if (riga.problemi.includes('quantità dedotta')) {
      domande.push(`Puoi confermare la quantità di «${riga.description}»?`)
    }
    if (riga.problemi.includes('abbinamento da confermare')) {
      domande.push(`Per «${riga.description}»: puoi confermare il codice articolo?`)
    }
    if (riga.margineBps !== null && minimo > 0 && riga.margineBps < minimo) {
      motivi.push(`«${riga.description}» sotto il margine minimo`)
    }
  }

  const bloccante = motivi.length > 0
  const margineSottoSoglia = margineBps !== null && minimo > 0 && margineBps < minimo
  if (margineSottoSoglia) motivi.push('margine complessivo sotto la soglia aziendale')

  let trafficLight: Semaforo = 'green'
  if (bloccante || margineSottoSoglia || subtotalCents <= 0) {
    trafficLight = 'red'
  } else if (domande.length > 0 || margineBps === null) {
    trafficLight = 'yellow'
    if (margineBps === null) motivi.push('mancano i costi di acquisto per calcolare il margine')
  }

  const domandaSuggerita =
    trafficLight === 'yellow' && domande.length > 0
      ? `Per preparare il preventivo mi serve un chiarimento:\n${domande.map((d) => `· ${d}`).join('\n')}`
      : null

  return {
    righe,
    subtotalCents,
    shippingCents,
    vatCents,
    totalCents,
    margineBps,
    margineMinimoBps: minimo,
    trafficLight,
    motivi: Array.from(new Set(motivi)),
    domandaSuggerita,
  }
}

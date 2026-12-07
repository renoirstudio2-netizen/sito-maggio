type Finestra = { conteggio: number; scade: number }

const finestre = new Map<string, Finestra>()

/**
 * Limite semplice in memoria, sufficiente per un singolo processo.
 * Con più istanze il limite è per istanza: meglio di niente, e senza servizi.
 */
export function consentito(chiave: string, massimo: number, finestraMs: number): boolean {
  const adesso = Date.now()
  const attuale = finestre.get(chiave)

  if (!attuale || attuale.scade < adesso) {
    finestre.set(chiave, { conteggio: 1, scade: adesso + finestraMs })
    return true
  }

  if (attuale.conteggio >= massimo) return false

  attuale.conteggio += 1
  return true
}

/** Utile nei test e dopo un deploy per non lasciare memoria appesa. */
export function azzeraLimiti() {
  finestre.clear()
}

/**
 * Strumentazione minima (P16).
 *
 * Le query a Supabase passano tutte da qui: si misura la durata e si tiene un
 * anello degli ultimi eventi, così `npm run perf` può leggere quante query fa
 * una pagina e quanto costano. Nessun dato personale: solo etichetta e ms.
 */

export type EventoPerf = { tipo: 'query'; etichetta: string; ms: number; a: number }

const MASSIMO = 400

// Turbopack duplica i moduli tra i chunk: lo stato deve stare sul globale,
// altrimenti ogni pagina misura in un registro diverso e il report resta a 0.
const CHIAVE = Symbol.for('fasterday.perf')
type Registro = { eventi: EventoPerf[] }
const registro: Registro = ((globalThis as unknown as Record<symbol, Registro>)[CHIAVE] ??= {
  eventi: [],
})
const eventi = registro.eventi

/** Etichetta leggibile: la tabella PostgREST che stiamo interrogando. */
function etichettaDa(url: string): string {
  try {
    const percorso = new URL(url).pathname
    const tabelle = percorso.split('/rest/v1/')[1]
    return tabelle ? `db:${tabelle.split('?')[0]}` : 'http'
  } catch {
    return 'http'
  }
}

/** fetch con cronometro: da passare a Supabase come `global.fetch`. */
export async function fetchMisurato(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const inizio = performance.now()

  try {
    return await fetch(input, init)
  } finally {
    const ms = Math.round(performance.now() - inizio)
    eventi.push({ tipo: 'query', etichetta: etichettaDa(url), ms, a: Date.now() })
    if (eventi.length > MASSIMO) eventi.shift()

    if (process.env.PERF_LOG === '1') {
      console.log(`[perf] ${ms}ms ${etichettaDa(url)}`)
    }
  }
}

/** Misura un blocco di lavoro qualsiasi (estrazione, prezzi, invio). */
export async function misura<T>(etichetta: string, lavoro: () => Promise<T>): Promise<T> {
  const inizio = performance.now()
  try {
    return await lavoro()
  } finally {
    const ms = Math.round(performance.now() - inizio)
    eventi.push({ tipo: 'query', etichetta, ms, a: Date.now() })
    if (eventi.length > MASSIMO) eventi.shift()
    if (process.env.PERF_LOG === '1') console.log(`[perf] ${ms}ms ${etichetta}`)
  }
}

export type RiepilogoPerf = {
  eventi: number
  query: Array<{ etichetta: string; quante: number; totaleMs: number; p95Ms: number }>
}

/** Aggrega gli eventi raccolti: quante volte e quanto costa ogni etichetta. */
export function riepilogoPerf(daMs?: number): RiepilogoPerf {
  const considerati = daMs ? eventi.filter((evento) => evento.a >= daMs) : eventi

  const perEtichetta = new Map<string, number[]>()
  for (const evento of considerati) {
    const elenco = perEtichetta.get(evento.etichetta) ?? []
    elenco.push(evento.ms)
    perEtichetta.set(evento.etichetta, elenco)
  }

  const query = [...perEtichetta.entries()]
    .map(([etichetta, tempi]) => {
      const ordinati = [...tempi].sort((a, b) => a - b)
      return {
        etichetta,
        quante: tempi.length,
        totaleMs: tempi.reduce((somma, tempo) => somma + tempo, 0),
        p95Ms: ordinati[Math.min(ordinati.length - 1, Math.floor(ordinati.length * 0.95))],
      }
    })
    .sort((a, b) => b.totaleMs - a.totaleMs)

  return { eventi: considerati.length, query }
}

export function azzeraPerf() {
  eventi.length = 0
}

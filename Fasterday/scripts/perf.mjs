/**
 * P16 · Misura prima di correggere.
 *
 * npm run perf
 *
 * Fa la build di produzione, avvia il server, apre le 8 pagine principali con
 * una sessione vera e stampa: TTFB, numero e durata delle query lato server,
 * peso del JS per pagina.
 *
 * Nota onesta: LCP richiede un browser. Qui misuriamo TTFB e peso del JS, che
 * sono le due cause che possiamo correggere nel codice.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const PORTA = Number(process.env.PERF_PORT ?? 3100)
const BASE = process.env.PERF_URL ?? `http://localhost:${PORTA}`

function envLocale() {
  const file = path.join(process.cwd(), '.env.local')
  if (!fs.existsSync(file)) return {}
  const valori = {}
  for (const riga of fs.readFileSync(file, 'utf8').split('\n')) {
    const trovato = riga.match(/^([A-Z0-9_]+)=(.*)$/)
    if (trovato) valori[trovato[1]] = trovato[2].replace(/^"|"$/g, '')
  }
  return valori
}

const env = { ...envLocale(), ...process.env }
const ROTTE = ['/', '/dashboard', '/requests', '/quotes', '/pipeline', '/customers', '/knowledge', '/followups']

async function sessione() {
  const risposta = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: env.PERF_EMAIL ?? 'amine.amine@live.it',
      password: env.PERF_PASSWORD ?? 'Fasterday2026!',
    }),
  })
  const dati = await risposta.json()
  if (!dati.access_token) throw new Error(`login fallito: ${JSON.stringify(dati).slice(0, 200)}`)
  const prefisso = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split('.')[0]
  return `sb-${prefisso}-auth-token=base64-${Buffer.from(JSON.stringify(dati)).toString('base64url')}`
}

async function avviaServer() {
  if (process.env.PERF_URL) return null

  const server = spawn('npx', ['next', 'start', '-p', String(PORTA)], {
    stdio: 'ignore',
    env: { ...process.env, NODE_ENV: 'production' },
  })

  for (let tentativo = 0; tentativo < 60; tentativo += 1) {
    try {
      await fetch(BASE + '/login')
      return server
    } catch {
      await new Promise((r) => setTimeout(r, 500))
    }
  }

  server.kill()
  throw new Error('il server non ha risposto entro 30 secondi')
}

async function pesoJs(html, cookie, cache) {
  const sorgenti = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1])
  const unici = [...new Set(sorgenti)].filter((src) => src.startsWith('/'))

  let compresso = 0
  let grezzo = 0

  for (const src of unici) {
    if (cache.has(src)) {
      compresso += cache.get(src).compresso
      grezzo += cache.get(src).grezzo
      continue
    }
    const risposta = await fetch(BASE + src, { headers: { cookie } })
    const testo = await risposta.text()
    const dimensione = {
      compresso: Number(risposta.headers.get('content-length') ?? 0) || Buffer.byteLength(testo),
      grezzo: Buffer.byteLength(testo),
    }
    cache.set(src, dimensione)
    compresso += dimensione.compresso
    grezzo += dimensione.grezzo
  }

  return Math.round((compresso || grezzo) / 1024)
}

async function riepilogoQuery() {
  if (!env.CRON_SECRET) return null
  const risposta = await fetch(`${BASE}/api/perf`, {
    headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
  })
  if (!risposta.ok) return null
  return risposta.json()
}

async function azzeraQuery() {
  if (!env.CRON_SECRET) return
  await fetch(`${BASE}/api/perf?azzera=1`, {
    headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
  })
}

const server = await avviaServer()
const cookie = await sessione()

const cache = new Map()
const righe = []

for (const rotta of ROTTE) {
  // Si azzera prima di ogni rotta: così le query si attribuiscono davvero.
  await azzeraQuery()

  const tempi = []
  let html = ''
  let stato = 0

  for (let giro = 0; giro < 3; giro += 1) {
    const partenza = performance.now()
    const risposta = await fetch(BASE + rotta, { headers: { cookie }, redirect: 'manual' })
    html = await risposta.text()
    stato = risposta.status
    tempi.push(performance.now() - partenza)
  }

  tempi.sort((a, b) => a - b)
  const perf = await riepilogoQuery()
  const query = (perf?.query ?? []).reduce(
    (acc, voce) => ({ quante: acc.quante + voce.quante, ms: acc.ms + voce.totaleMs }),
    { quante: 0, ms: 0 },
  )

  righe.push({
    rotta: stato === 200 ? rotta : `${rotta} (${stato})`,
    ttfb: Math.round(tempi[1] ?? tempi[0]),
    // Media per visita: 3 richieste per rotta.
    query: Math.round(query.quante / 3),
    queryMs: Math.round(query.ms / 3),
    js: await pesoJs(html, cookie, cache),
    dettaglio: (perf?.query ?? []).slice(0, 4),
  })
}

console.log('')
console.log('Dove va il tempo, per rotta:')
for (const riga of righe) {
  const voci = (riga.dettaglio ?? [])
    .map((voce) => `${voce.etichetta.replace('db:', '')} ${Math.round(voce.totaleMs / 3)}ms`)
    .join(', ')
  if (voci) console.log(`  ${riga.rotta.padEnd(16)} ${voci}`)
}

console.log('')
console.log('rotta'.padEnd(20), 'TTFB'.padStart(7), 'query'.padStart(6), 'query ms'.padStart(9), 'JS'.padStart(8))
for (const riga of righe) {
  console.log(
    riga.rotta.padEnd(20),
    `${riga.ttfb}ms`.padStart(7),
    String(riga.query).padStart(6),
    `${riga.queryMs}ms`.padStart(9),
    `${riga.js}KB`.padStart(8),
  )
}

server?.kill()

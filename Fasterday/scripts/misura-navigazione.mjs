/**
 * Misura i tempi di navigazione con una sessione vera (account demo).
 * Uso: node scripts/misura-navigazione.mjs
 */
const BASE = 'https://fasterday.renoir.site'
const SUPABASE = 'https://rarfnsfmhjjbbummxqbk.supabase.co'
const email = 'amine.amine@live.it'
const password = 'Fasterday2026!'

const anon = process.env.ANON_KEY

const risposta = await fetch(`${SUPABASE}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: anon, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
})
const sessione = await risposta.json()
if (!sessione.access_token) {
  console.error('login fallito', sessione)
  process.exit(1)
}

const valore = 'base64-' + Buffer.from(JSON.stringify(sessione)).toString('base64url')
const cookie = `sb-rarfnsfmhjjbbummxqbk-auth-token=${valore}`

const rotte = ['/', '/requests', '/quotes', '/pipeline', '/knowledge', '/followups', '/settings/mail']

for (const rotta of rotte) {
  const tempi = []
  for (let giro = 0; giro < 3; giro++) {
    const inizio = performance.now()
    const res = await fetch(BASE + rotta, { headers: { cookie }, redirect: 'manual' })
    await res.text()
    tempi.push(performance.now() - inizio)
    if (giro === 0 && res.status !== 200) console.log(`  (${rotta} → ${res.status})`)
  }
  tempi.sort((a, b) => a - b)
  console.log(`${rotta.padEnd(16)} mediana ${Math.round(tempi[1])} ms  (min ${Math.round(tempi[0])})`)
}

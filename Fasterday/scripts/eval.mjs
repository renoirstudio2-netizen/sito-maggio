/**
 * Valutazione di precisione (P14), da riga di comando.
 *
 * Uso: npm run eval
 * Legge .env.local per URL, CRON_SECRET e EVAL_ORGANIZZAZIONE.
 * Esce con codice 1 se le soglie non sono rispettate: così può bloccare un
 * rilascio in CI.
 */
import fs from 'node:fs'
import path from 'node:path'

function envLocale() {
  const file = path.join(process.cwd(), '.env.local')
  if (!fs.existsSync(file)) return {}
  const righe = fs.readFileSync(file, 'utf8').split('\n')
  const valori = {}
  for (const riga of righe) {
    const trovato = riga.match(/^([A-Z0-9_]+)=(.*)$/)
    if (trovato) valori[trovato[1]] = trovato[2].replace(/^"|"$/g, '')
  }
  return valori
}

const env = { ...envLocale(), ...process.env }
const base = env.EVAL_BASE_URL ?? 'https://fasterday.renoir.site'
const segreto = env.CRON_SECRET
const organizzazione = env.EVAL_ORGANIZZAZIONE

if (!segreto || !organizzazione) {
  console.error('Servono CRON_SECRET e EVAL_ORGANIZZAZIONE (in .env.local).')
  process.exit(1)
}

console.log(`Valutazione su ${base} …`)

const risposta = await fetch(`${base}/api/eval?organizzazione=${organizzazione}`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${segreto}` },
})

if (!risposta.ok) {
  console.error('Valutazione non eseguita:', risposta.status, await risposta.text())
  process.exit(1)
}

const report = await risposta.json()
const percentuale = (valore) => `${(valore * 100).toFixed(1)}%`

console.log('')
console.log(`Casi: ${report.casi}`)
console.log(`Campi estratti corretti: ${percentuale(report.metriche.campi)}`)
console.log(`Abbinamento al catalogo: ${percentuale(report.metriche.abbinamento)}`)
console.log(`Prezzo esatto sulle righe verdi: ${percentuale(report.metriche.prezzoEsatto)}`)
console.log(`Falsi verdi: ${percentuale(report.metriche.falsiVerdiPct)}`)
console.log(`Semafori gialli/rossi gestiti: ${report.semaforiGestiti}`)

if (report.dettagli?.length) {
  console.log('')
  console.log('Da sistemare:')
  for (const voce of report.dettagli.slice(0, 15)) console.log(` - ${voce.problema}`)
}

if (!report.superate) {
  console.error('')
  console.error('Soglie non rispettate: falsi verdi ≤ 1%, abbinamento ≥ 95%, prezzo esatto 100%.')
  process.exit(1)
}

console.log('')
console.log('Soglie rispettate.')

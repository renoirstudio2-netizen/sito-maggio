const risposta = await fetch('https://openrouter.ai/api/v1/models')
const dati = await risposta.json()
const gratuiti = dati.data
  .filter((m) => m.id.endsWith(':free'))
  .sort((a, b) => (b.context_length || 0) - (a.context_length || 0))

console.log('gratuiti disponibili:', gratuiti.length)
for (const m of gratuiti.slice(0, 15)) {
  console.log(String(m.context_length || 0).padStart(8), m.id)
}

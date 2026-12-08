const KEY = process.env.OPENROUTER_API_KEY
const modelli = [
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'google/gemma-4-31b-it:free',
  'particle-ai/particle-1:free',
  'scaledown/toolcall:free',
]

for (const modello of modelli) {
  const inizio = Date.now()
  const risposta = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: modello,
      max_tokens: 120,
      messages: [
        {
          role: 'user',
          content:
            'Rispondi SOLO con JSON: {"risposta": string}. Domanda: qual è il prodotto più economico a listino?',
        },
      ],
    }),
  })

  const corpo = await risposta.json().catch(() => ({}))
  const testo = corpo?.choices?.[0]?.message?.content ?? corpo?.error?.message ?? ''
  console.log(
    `${modello} → ${risposta.status} ${Date.now() - inizio}ms · ${String(testo).slice(0, 90).replace(/\n/g, ' ')}`,
  )
}

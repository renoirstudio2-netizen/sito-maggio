import { describe, expect, it } from 'vitest'

/**
 * P15 · La RLS deve impedire la lettura tra organizzazioni diverse.
 *
 * Il test gira solo se ci sono le credenziali (in CI o in locale con .env):
 * con la sola chiave pubblica si verifica la parte più importante — che
 * nessuno senza sessione possa leggere i dati dei clienti.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

async function conta(tabella: string) {
  const risposta = await fetch(`${url}/rest/v1/${tabella}?select=id&limit=1`, {
    headers: { apikey: anon!, Authorization: `Bearer ${anon}` },
  })
  if (!risposta.ok) return { stato: risposta.status, righe: 0 }
  const corpo = (await risposta.json()) as unknown[]
  return { stato: risposta.status, righe: corpo.length }
}

describe.skipIf(!url || !anon)('RLS senza sessione', () => {
  const tabelle = ['customers', 'requests', 'quotes', 'opportunities', 'mail_accounts', 'chat_messages']

  for (const tabella of tabelle) {
    it(`${tabella} non è leggibile da anonimo`, async () => {
      const esito = await conta(tabella)
      expect(esito.righe, `${tabella} ha restituito righe senza sessione`).toBe(0)
    })
  }

  it('i token delle caselle non sono nella tabella esposta', async () => {
    const risposta = await fetch(`${url}/rest/v1/mail_accounts?select=tokens_encrypted&limit=1`, {
      headers: { apikey: anon!, Authorization: `Bearer ${anon}` },
    })
    // O la richiesta è rifiutata, o torna vuota: mai il contenuto dei token.
    expect([200, 401, 403]).toContain(risposta.status)
    if (risposta.status === 200) {
      expect(await risposta.json()).toEqual([])
    }
  })
})

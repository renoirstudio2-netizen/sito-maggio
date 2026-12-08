import { describe, expect, it } from 'vitest'

import { catalogoPerModello, eseguiTool, REGISTRO, trovaTool } from '@/lib/agent/tools'

const contesto = {
  organizzazioneId: '00000000-0000-0000-0000-000000000000',
  utenteId: '00000000-0000-0000-0000-000000000001',
}

describe('registro dei tool (P17)', () => {
  it('ogni tool ha nome unico, descrizione in italiano e rischio dichiarato', () => {
    const nomi = new Set<string>()

    for (const tool of REGISTRO) {
      expect(tool.nome).toMatch(/^[a-z0-9_]+$/)
      expect(nomi.has(tool.nome)).toBe(false)
      nomi.add(tool.nome)
      expect(tool.descrizione.length).toBeGreaterThan(10)
      expect(['basso', 'medio', 'alto']).toContain(tool.rischio)
      expect(typeof tool.esegui).toBe('function')
    }
  })

  it('copre lettura e azione, come chiede il piano', () => {
    const nomi = REGISTRO.map((voce) => voce.nome)

    for (const atteso of [
      'search_opportunities',
      'pipeline_stats',
      'list_requests',
      'customer_360',
      'search_price_list',
      'get_rules',
      'get_activity_log',
      'describe_app',
    ]) {
      expect(nomi).toContain(atteso)
    }

    for (const atteso of ['update_opportunity_stage', 'update_price_entry', 'draft_email']) {
      expect(nomi).toContain(atteso)
    }
  })

  it('il catalogo per il modello elenca tutti gli strumenti con il rischio', () => {
    const catalogo = catalogoPerModello()
    for (const tool of REGISTRO) {
      expect(catalogo).toContain(tool.nome)
      expect(catalogo).toContain(`(${tool.rischio})`)
    }
  })

  it('uno strumento inesistente è un errore, non un’eccezione', async () => {
    const esito = await eseguiTool('non_esiste', contesto, {})
    expect(esito.tipo).toBe('errore')
  })

  it('gli argomenti vengono validati con Zod prima di toccare il database', async () => {
    const esito = await eseguiTool('update_opportunity_stage', contesto, { cliente: '' })
    expect(esito.tipo).toBe('errore')
    if (esito.tipo === 'errore') expect(esito.errore).toContain('Argomenti non validi')
  })

  it('le azioni rischiose non partono senza conferma', async () => {
    const esito = await eseguiTool('update_opportunity_stage', contesto, {
      cliente: 'Rossi',
      fase: 'negotiation',
    })

    expect(esito.tipo).toBe('conferma')
    if (esito.tipo === 'conferma') {
      expect(esito.rischio).toBe('medio')
      expect(esito.argomenti).toMatchObject({ cliente: 'Rossi', fase: 'negotiation' })
    }
  })

  it('la scrittura del prezzo è ad alto rischio: due conferme per un errore', async () => {
    const tool = trovaTool('update_price_entry')
    expect(tool?.rischio).toBe('alto')

    const esito = await eseguiTool('update_price_entry', contesto, { prodotto: 'viti', prezzoCents: 12 })
    expect(esito.tipo).toBe('conferma')
  })
})

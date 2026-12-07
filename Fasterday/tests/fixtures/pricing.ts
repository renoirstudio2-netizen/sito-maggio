import type { IngressoMotore, RigaIngresso } from '@/lib/pricing/engine'

/** Dati di prova condivisi dai test del motore prezzi. */
export const OGGI = new Date('2026-12-07T10:00:00Z')

export function riga(parziale: Partial<RigaIngresso> = {}): RigaIngresso {
  return {
    productId: 'A',
    description: 'Finestra PVC 70',
    qty: 2,
    confidence: 1,
    qtyEsplicita: true,
    ...parziale,
  }
}

export function ingresso(parziale: Partial<IngressoMotore> = {}): IngressoMotore {
  return {
    oggi: OGGI,
    righe: [riga()],
    listino: [
      { id: 'p1', productId: 'A', unitPriceCents: 10000, minQty: 1 },
      { id: 'p1-10', productId: 'A', unitPriceCents: 9000, minQty: 10 },
      { id: 'p2', productId: 'B', unitPriceCents: 25000, minQty: 1 },
      { id: 'p3', productId: 'C', unitPriceCents: 3333, minQty: 1 },
    ],
    regole: [
      { id: 'margine', type: 'margin_floor', params: { min_bps: 1500 }, priority: 10 },
      {
        id: 'volume',
        type: 'volume_tier',
        params: { tiers: [{ min_qty: 10, discount_bps: 700 }] },
        priority: 20,
      },
      { id: 'sconto', type: 'customer_discount', params: { default_bps: 0 }, priority: 30 },
      {
        id: 'sped',
        type: 'shipping',
        params: { base_cents: 9000, free_over_cents: 500000 },
        priority: 40,
      },
    ],
    costi: { A: 6000, B: 20000, C: 2000 },
    ...parziale,
  }
}

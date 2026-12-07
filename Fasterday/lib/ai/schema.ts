import { z } from 'zod'

/**
 * Contratto dell'estrazione: quello che l'LLM deve restituire, niente di più.
 * Se un dato non c'è nel messaggio resta `null` e finisce in `missing_fields`.
 */
export const schemaEstrazione = z.object({
  is_quote_request: z.boolean(),
  language: z.string().min(2).max(5).default('it'),
  customer: z.object({
    name: z.string().nullable(),
    vat: z.string().nullable(),
    contact: z.string().nullable(),
  }),
  items: z
    .array(
      z.object({
        description: z.string().min(1),
        quantity: z.number().nullable(),
        uom: z.string().nullable(),
        dimensions: z.string().nullable(),
        material: z.string().nullable(),
        notes: z.string().nullable(),
        requested_delivery: z.string().nullable(),
      }),
    )
    .max(60),
  global: z.object({
    deadline: z.string().nullable(),
    budget: z.string().nullable(),
    delivery_place: z.string().nullable(),
  }),
  missing_fields: z.array(z.string()).max(30),
})

export type Estrazione = z.infer<typeof schemaEstrazione>

export const SISTEMA_ESTRAZIONE = `Sei un estrattore di dati per un ufficio commerciale italiano.
Leggi il messaggio del cliente e restituisci SOLO un oggetto JSON con questa forma esatta:
{
  "is_quote_request": boolean,
  "language": "it",
  "customer": { "name": string|null, "vat": string|null, "contact": string|null },
  "items": [
    {
      "description": string,
      "quantity": number|null,
      "uom": string|null,
      "dimensions": string|null,
      "material": string|null,
      "notes": string|null,
      "requested_delivery": string|null
    }
  ],
  "global": { "deadline": string|null, "budget": string|null, "delivery_place": string|null },
  "missing_fields": string[]
}

Regole inderogabili:
1. Non inventare nulla. Se un dato non è scritto nel messaggio, metti null e aggiungi il nome del campo a missing_fields.
2. Non calcolare prezzi, sconti o totali: non è il tuo compito.
3. Le quantità sono numeri; se il cliente scrive "una decina" metti null e segnala la quantità in missing_fields.
4. Non tradurre le descrizioni: copiale come sono scritte.
5. Se il messaggio non è una richiesta di preventivo, is_quote_request è false e items resta vuoto.
Rispondi con il JSON e nient'altro.`

export function promptUtente(testo: string, errorePrecedente?: string): string {
  const base = `Messaggio del cliente:\n"""\n${testo.slice(0, 8000)}\n"""`
  if (!errorePrecedente) return base
  return `${base}\n\nLa risposta precedente non rispettava lo schema (${errorePrecedente}). Restituisci un JSON valido e completo.`
}

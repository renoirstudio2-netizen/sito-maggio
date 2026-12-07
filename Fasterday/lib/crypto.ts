import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

/**
 * Cifratura dei token delle caselle email (AES-256-GCM).
 *
 * La chiave sta in MAIL_TOKEN_KEY (env, mai nel repo). Si usa SHA-256 della
 * stringa per avere sempre 32 byte, così la chiave può essere una passphrase
 * qualsiasi. Formato del testo cifrato: `v1.<iv>.<tag>.<dati>` in base64url,
 * con IV casuale a ogni cifratura: due cifrature dello stesso token differiscono.
 */

const ALGORITMO = 'aes-256-gcm'
const VERSIONE = 'v1'

function chiave(): Buffer {
  const grezza = process.env.MAIL_TOKEN_KEY
  if (!grezza || grezza.length < 16) {
    throw new Error('MAIL_TOKEN_KEY mancante o troppo corta (minimo 16 caratteri).')
  }
  return createHash('sha256').update(grezza).digest()
}

export function cifra(testo: string): string {
  const iv = randomBytes(12)
  const cifratore = createCipheriv(ALGORITMO, chiave(), iv)
  const dati = Buffer.concat([cifratore.update(testo, 'utf8'), cifratore.final()])
  const tag = cifratore.getAuthTag()

  return [VERSIONE, iv.toString('base64url'), tag.toString('base64url'), dati.toString('base64url')].join('.')
}

export function decifra(valore: string): string {
  const pezzi = valore.split('.')
  if (pezzi.length !== 4) throw new Error('Token cifrato in formato sconosciuto.')

  const [versione, ivTesto, tagTesto, datiTesto] = pezzi
  if (versione !== VERSIONE) throw new Error(`Versione di cifratura non supportata: ${versione}`)

  const decifratore = createDecipheriv(ALGORITMO, chiave(), Buffer.from(ivTesto, 'base64url'))
  decifratore.setAuthTag(Buffer.from(tagTesto, 'base64url'))

  const chiaro = Buffer.concat([
    decifratore.update(Buffer.from(datiTesto, 'base64url')),
    decifratore.final(),
  ])

  return chiaro.toString('utf8')
}

/** Cifra un oggetto (i token di un account) e restituisce la stringa da salvare. */
export function cifraToken(token: Record<string, unknown>): string {
  return cifra(JSON.stringify(token))
}

export function decifraToken<T extends Record<string, unknown>>(valore: string): T {
  return JSON.parse(decifra(valore)) as T
}

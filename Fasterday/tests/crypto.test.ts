import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { cifra, cifraToken, decifra, decifraToken } from '@/lib/crypto'

beforeEach(() => vi.stubEnv('MAIL_TOKEN_KEY', 'chiave-di-prova-lunga-abbastanza'))
afterEach(() => vi.unstubAllEnvs())

describe('cifratura dei token', () => {
  it('fa andata e ritorno senza perdere nulla', () => {
    const token = 'ya29.a0AfH6SMA-esempio-di-access-token'
    expect(decifra(cifra(token))).toBe(token)
  })

  it('cifra due volte lo stesso testo in modo diverso', () => {
    const token = 'refresh-token-123'
    expect(cifra(token)).not.toBe(cifra(token))
  })

  it('rifiuta un testo cifrato manomesso', () => {
    const cifrato = cifra('token')
    expect(() => decifra(`${cifrato.slice(0, -3)}abc`)).toThrow()
  })

  it('rifiuta una chiave diversa', () => {
    const cifrato = cifra('token')
    vi.stubEnv('MAIL_TOKEN_KEY', 'altra-chiave-completamente-diversa')
    expect(() => decifra(cifrato)).toThrow()
  })

  it('cifra e rilegge un oggetto di token', () => {
    const token = { accessToken: 'abc', refreshToken: 'def', expiresAt: 123 }
    expect(decifraToken(cifraToken(token))).toEqual(token)
  })

  it('rifiuta un formato sconosciuto', () => {
    expect(() => decifra('non-e-un-token')).toThrow(/formato/i)
  })

  it('rifiuta una chiave assente', () => {
    vi.stubEnv('MAIL_TOKEN_KEY', '')
    expect(() => cifra('token')).toThrow(/MAIL_TOKEN_KEY/)
  })
})

import type { BozzaEmail, EsitoConnessione, EsitoLettura, MailConnector, MessaggioEmail, TokenMail } from './connector'

/**
 * Gmail tramite API di Google: nessun provider intermedio.
 * Permessi: gmail.readonly, gmail.send, gmail.compose + openid/email.
 *
 * listNewMessages usa historyId come cursore; send passa threadId, così la
 * risposta resta nella conversazione del cliente e non apre un thread nuovo.
 */

const OAUTH = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN = 'https://oauth2.googleapis.com/token'
const API = 'https://gmail.googleapis.com/gmail/v1/users/me'

const SCOPE = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
].join(' ')

function configurazione() {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const base = process.env.APP_URL ?? 'https://fasterday.renoir.site'
  if (!clientId || !clientSecret) throw new Error('Credenziali Google mancanti.')
  return { clientId, clientSecret, redirectUri: `${base}/api/mail/callback/google` }
}

export function urlAutorizzazione(stato: string): string {
  const { clientId, redirectUri } = configurazione()
  const parametri = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state: stato,
  })
  return `${OAUTH}?${parametri.toString()}`
}

async function scambia(parametri: Record<string, string>) {
  const risposta = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(parametri).toString(),
  })
  if (!risposta.ok) throw new Error(`Google ha rifiutato il token (${risposta.status})`)
  return (await risposta.json()) as { access_token: string; refresh_token?: string; expires_in: number }
}

export async function scambiaCodice(codice: string): Promise<TokenMail & { email: string }> {
  const { clientId, clientSecret, redirectUri } = configurazione()
  const dati = await scambia({
    code: codice,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  })

  const profilo = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { authorization: `Bearer ${dati.access_token}` },
  })
  const utente = (await profilo.json()) as { email?: string }

  return {
    accessToken: dati.access_token,
    refreshToken: dati.refresh_token,
    expiresAt: Date.now() + (dati.expires_in ?? 3600) * 1000,
    email: utente.email ?? '',
  }
}

export class GmailConnector implements MailConnector {
  private token: TokenMail

  constructor(token: TokenMail) {
    this.token = token
  }

  /** Il chiamante risalva i token rinfrescati, sempre cifrati. */
  get tokenAggiornato() {
    return this.token
  }

  private async intestazioni() {
    this.token = await rinfresca(this.token)
    return { authorization: `Bearer ${this.token.accessToken}` }
  }

  async connect(): Promise<EsitoConnessione> {
    const risposta = await fetch(`${API}/profile`, { headers: await this.intestazioni() })
    if (!risposta.ok) throw new Error('Gmail non accessibile con questi permessi.')
    const profilo = (await risposta.json()) as { emailAddress: string }
    return { email: profilo.emailAddress, scopes: SCOPE.split(' ') }
  }

  async listNewMessages(sinceCursor: string | null): Promise<EsitoLettura> {
    const intestazioni = await this.intestazioni()

    if (sinceCursor) {
      const storico = await fetch(
        `${API}/history?startHistoryId=${encodeURIComponent(sinceCursor)}&historyTypes=messageAdded`,
        { headers: intestazioni },
      )
      if (storico.ok) {
        const dati = (await storico.json()) as {
          history?: Array<{ messages?: Array<{ id: string }> }>
          historyId?: string
        }
        const identificativi = Array.from(
          new Set((dati.history ?? []).flatMap((voce) => (voce.messages ?? []).map((m) => m.id))),
        ).slice(0, 40)
        const messaggi = await this.leggi(identificativi)
        return { messaggi, cursor: dati.historyId ?? sinceCursor }
      }
    }

    const profilo = await fetch(`${API}/profile`, { headers: intestazioni })
    const { historyId } = (await profilo.json()) as { historyId: string }

    const elenco = await fetch(
      `${API}/messages?maxResults=25&q=${encodeURIComponent('in:inbox newer_than:3d')}`,
      { headers: intestazioni },
    )
    const trovati = (await elenco.json()) as { messages?: Array<{ id: string }> }
    const messaggi = await this.leggi((trovati.messages ?? []).map((voce) => voce.id))

    return { messaggi, cursor: historyId }
  }

  private async leggi(identificativi: string[]): Promise<MessaggioEmail[]> {
    const messaggi: MessaggioEmail[] = []

    for (const id of identificativi.slice(0, 25)) {
      const risposta = await fetch(`${API}/messages/${id}?format=full`, {
        headers: await this.intestazioni(),
      })
      if (!risposta.ok) continue

      const dati = (await risposta.json()) as {
        id: string
        threadId: string
        internalDate?: string
        snippet?: string
        payload?: { headers?: Array<{ name: string; value: string }> }
      }

      const intestazioni = dati.payload?.headers ?? []
      const valore = (nome: string) =>
        intestazioni.find((h) => h.name.toLowerCase() === nome.toLowerCase())?.value ?? ''
      const da = valore('From')

      messaggi.push({
        providerMessageId: dati.id,
        threadId: dati.threadId,
        from: {
          email: da.match(/<([^>]+)>/)?.[1] ?? da,
          name: da.replace(/<[^>]+>/, '').replace(/"/g, '').trim() || undefined,
        },
        to: valore('To').split(',').map((voce) => voce.trim()).filter(Boolean),
        subject: valore('Subject'),
        bodyText: dati.snippet ?? '',
        attachments: [],
        receivedAt: new Date(Number(dati.internalDate ?? Date.now())),
      })
    }

    return messaggi
  }

  async getThread(threadId: string): Promise<MessaggioEmail[]> {
    const tutte = await this.listNewMessages(null)
    return tutte.messaggi.filter((messaggio) => messaggio.threadId === threadId)
  }

  private grezzo(bozza: BozzaEmail): string {
    const intestazioni = [
      `To: ${bozza.to.join(', ')}`,
      bozza.cc?.length ? `Cc: ${bozza.cc.join(', ')}` : '',
      bozza.bcc?.length ? `Bcc: ${bozza.bcc.join(', ')}` : '',
      `Subject: ${bozza.subject}`,
      'MIME-Version: 1.0',
    ].filter(Boolean)

    const allegati = bozza.attachments.filter((allegato) => allegato.contenuto)

    if (allegati.length === 0) {
      const righe = [...intestazioni, 'Content-Type: text/plain; charset="UTF-8"', '', bozza.body]
      return Buffer.from(righe.join('\r\n')).toString('base64url')
    }

    const confine = `fasterday-${Date.now()}`
    const righe: string[] = [
      ...intestazioni,
      `Content-Type: multipart/mixed; boundary="${confine}"`,
      '',
      `--${confine}`,
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      bozza.body,
      '',
    ]

    for (const allegato of allegati) {
      const base64 = (allegato.contenuto as Buffer).toString('base64').replace(/(.{76})/g, '$1\r\n')
      righe.push(
        `--${confine}`,
        `Content-Type: ${allegato.mimeType}; name="${allegato.filename}"`,
        'Content-Transfer-Encoding: base64',
        `Content-Disposition: attachment; filename="${allegato.filename}"`,
        '',
        base64,
        '',
      )
    }

    righe.push(`--${confine}--`)
    return Buffer.from(righe.join('\r\n')).toString('base64url')
  }

  async createDraft(bozza: BozzaEmail): Promise<{ providerDraftId: string }> {
    const risposta = await fetch(`${API}/drafts`, {
      method: 'POST',
      headers: { ...(await this.intestazioni()), 'content-type': 'application/json' },
      body: JSON.stringify({ message: { raw: this.grezzo(bozza) } }),
    })
    if (!risposta.ok) throw new Error('Gmail non ha salvato la bozza.')
    return { providerDraftId: ((await risposta.json()) as { id: string }).id }
  }

  async send(bozza: BozzaEmail, threadId?: string | null) {
    const corpo: Record<string, unknown> = { raw: this.grezzo(bozza) }
    if (threadId) corpo.threadId = threadId

    const risposta = await fetch(`${API}/messages/send`, {
      method: 'POST',
      headers: { ...(await this.intestazioni()), 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    })
    if (!risposta.ok) throw new Error('Gmail non ha inviato il messaggio.')
    const dati = (await risposta.json()) as { id: string; threadId: string }
    return { providerMessageId: dati.id, threadId: dati.threadId }
  }

  async disconnect(): Promise<void> {
    const token = this.token.refreshToken ?? this.token.accessToken
    if (token) {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
        method: 'POST',
      }).catch(() => undefined)
    }
    this.token = {}
  }
}

/** Rinfresca l'access token quando sta per scadere (o è già scaduto). */
async function rinfresca(token: TokenMail): Promise<TokenMail> {
  if (token.accessToken && token.expiresAt && token.expiresAt > Date.now() + 60_000) return token
  if (!token.refreshToken) throw new Error('Refresh token assente: la casella va ricollegata.')

  const { clientId, clientSecret } = configurazione()
  const dati = await scambia({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: token.refreshToken,
    grant_type: 'refresh_token',
  })

  return {
    ...token,
    accessToken: dati.access_token,
    expiresAt: Date.now() + (dati.expires_in ?? 3600) * 1000,
  }
}

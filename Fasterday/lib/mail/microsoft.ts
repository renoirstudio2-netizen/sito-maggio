import type { BozzaEmail, EsitoConnessione, EsitoLettura, MailConnector, MessaggioEmail, TokenMail } from './connector'

/**
 * Outlook / Microsoft 365 tramite Microsoft Graph.
 * Permessi: openid email offline_access Mail.Read Mail.Send Mail.ReadWrite.
 *
 * Il thread qui è `conversationId`, ma per rispondere *dentro* la conversazione
 * Graph vuole l'id di un messaggio: `send` riceve quello e usa createReply,
 * così il messaggio compare nella conversazione del cliente.
 */

const AUTORIZZAZIONE = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize'
const TOKEN = 'https://login.microsoftonline.com/common/oauth2/v2.0/token'
const API = 'https://graph.microsoft.com/v1.0'

const SCOPE = ['openid', 'email', 'offline_access', 'Mail.Read', 'Mail.Send', 'Mail.ReadWrite'].join(' ')

function configurazione() {
  const clientId = process.env.MICROSOFT_CLIENT_ID
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET
  const base = process.env.APP_URL ?? 'https://fasterday.renoir.site'
  if (!clientId || !clientSecret) throw new Error('Credenziali Microsoft mancanti.')
  return { clientId, clientSecret, redirectUri: `${base}/api/mail/callback/microsoft` }
}

export function urlAutorizzazione(stato: string): string {
  const { clientId, redirectUri } = configurazione()
  const parametri = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    response_mode: 'query',
    scope: SCOPE,
    state: stato,
  })
  return `${AUTORIZZAZIONE}?${parametri.toString()}`
}

async function scambia(parametri: Record<string, string>) {
  const risposta = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(parametri).toString(),
  })
  if (!risposta.ok) throw new Error(`Microsoft ha rifiutato il token (${risposta.status})`)
  return (await risposta.json()) as { access_token: string; refresh_token?: string; expires_in: number }
}

export async function scambiaCodice(codice: string): Promise<TokenMail & { email: string }> {
  const { clientId, clientSecret, redirectUri } = configurazione()
  const dati = await scambia({
    client_id: clientId,
    client_secret: clientSecret,
    code: codice,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  })

  const profilo = await fetch(`${API}/me`, {
    headers: { authorization: `Bearer ${dati.access_token}` },
  })
  const utente = (await profilo.json()) as { mail?: string; userPrincipalName?: string }

  return {
    accessToken: dati.access_token,
    refreshToken: dati.refresh_token,
    expiresAt: Date.now() + (dati.expires_in ?? 3600) * 1000,
    email: utente.mail ?? utente.userPrincipalName ?? '',
  }
}

export type MessaggioGraph = {
  id: string
  conversationId: string
  subject?: string
  bodyPreview?: string
  receivedDateTime?: string
  from?: { emailAddress?: { address?: string; name?: string } }
  toRecipients?: Array<{ emailAddress?: { address?: string } }>
}

export function converti(messaggio: MessaggioGraph): MessaggioEmail {
  return {
    providerMessageId: messaggio.id,
    threadId: messaggio.conversationId,
    from: {
      email: messaggio.from?.emailAddress?.address ?? '',
      name: messaggio.from?.emailAddress?.name,
    },
    to: (messaggio.toRecipients ?? [])
      .map((destinatario) => destinatario.emailAddress?.address ?? '')
      .filter(Boolean),
    subject: messaggio.subject ?? '',
    bodyText: messaggio.bodyPreview ?? '',
    attachments: [],
    receivedAt: new Date(messaggio.receivedDateTime ?? Date.now()),
  }
}

export class GraphConnector implements MailConnector {
  private token: TokenMail

  constructor(token: TokenMail) {
    this.token = token
  }

  get tokenAggiornato() {
    return this.token
  }

  private async intestazioni() {
    if (!this.token.accessToken || (this.token.expiresAt ?? 0) < Date.now() + 60_000) {
      if (!this.token.refreshToken) throw new Error('Refresh token assente: ricollega la casella.')
      const { clientId, clientSecret } = configurazione()
      const dati = await scambia({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: this.token.refreshToken,
        grant_type: 'refresh_token',
        scope: SCOPE,
      })
      this.token = {
        ...this.token,
        accessToken: dati.access_token,
        refreshToken: dati.refresh_token ?? this.token.refreshToken,
        expiresAt: Date.now() + (dati.expires_in ?? 3600) * 1000,
      }
    }
    return { authorization: `Bearer ${this.token.accessToken}` }
  }

  async connect(): Promise<EsitoConnessione> {
    const risposta = await fetch(`${API}/me`, { headers: await this.intestazioni() })
    if (!risposta.ok) throw new Error('Outlook non accessibile con questi permessi.')
    const utente = (await risposta.json()) as { mail?: string; userPrincipalName?: string }
    return { email: utente.mail ?? utente.userPrincipalName ?? '', scopes: SCOPE.split(' ') }
  }

  async listNewMessages(sinceCursor: string | null): Promise<EsitoLettura> {
    const indirizzo = sinceCursor
      ? `${API}/me/mailFolders/inbox/messages/delta?$deltatoken=${encodeURIComponent(sinceCursor)}`
      : `${API}/me/mailFolders/inbox/messages/delta?$top=25`

    const risposta = await fetch(indirizzo, { headers: await this.intestazioni() })
    if (!risposta.ok) return { messaggi: [], cursor: sinceCursor }

    const dati = (await risposta.json()) as { value?: MessaggioGraph[]; '@odata.deltaLink'?: string }
    const link = dati['@odata.deltaLink'] ?? ''
    const cursore = link.includes('$deltatoken=')
      ? decodeURIComponent(link.split('$deltatoken=')[1] ?? '')
      : sinceCursor

    return { messaggi: (dati.value ?? []).map(converti), cursor: cursore || null }
  }

  async getThread(threadId: string): Promise<MessaggioEmail[]> {
    const risposta = await fetch(
      `${API}/me/messages?$filter=conversationId eq '${threadId}'&$top=20`,
      { headers: await this.intestazioni() },
    )
    if (!risposta.ok) return []
    const dati = (await risposta.json()) as { value?: MessaggioGraph[] }
    return (dati.value ?? []).map(converti)
  }

  async createDraft(bozza: BozzaEmail): Promise<{ providerDraftId: string }> {
    const risposta = await fetch(`${API}/me/messages`, {
      method: 'POST',
      headers: { ...(await this.intestazioni()), 'content-type': 'application/json' },
      body: JSON.stringify({
        subject: bozza.subject,
        body: { contentType: 'Text', content: bozza.body },
        toRecipients: bozza.to.map((indirizzo) => ({ emailAddress: { address: indirizzo } })),
        ccRecipients: (bozza.cc ?? []).map((indirizzo) => ({ emailAddress: { address: indirizzo } })),
        bccRecipients: (bozza.bcc ?? []).map((indirizzo) => ({ emailAddress: { address: indirizzo } })),
      }),
    })
    if (!risposta.ok) throw new Error('Outlook non ha salvato la bozza.')
    return { providerDraftId: ((await risposta.json()) as { id: string }).id }
  }

  async send(bozza: BozzaEmail, threadId?: string | null) {
    const intestazioni = await this.intestazioni()

    // Dentro un thread: createReply sul messaggio, si corregge il testo, si invia.
    if (threadId) {
      const creata = await fetch(`${API}/me/messages/${threadId}/createReply`, {
        method: 'POST',
        headers: intestazioni,
      })

      if (creata.ok) {
        const nuova = (await creata.json()) as { id: string; conversationId: string }
        await fetch(`${API}/me/messages/${nuova.id}`, {
          method: 'PATCH',
          headers: { ...intestazioni, 'content-type': 'application/json' },
          body: JSON.stringify({
            body: { contentType: 'Text', content: bozza.body },
            toRecipients: bozza.to.map((indirizzo) => ({ emailAddress: { address: indirizzo } })),
          }),
        })
        await fetch(`${API}/me/messages/${nuova.id}/send`, { method: 'POST', headers: intestazioni })
        return { providerMessageId: nuova.id, threadId: nuova.conversationId }
      }
    }

    const inviata = await fetch(`${API}/me/sendMail`, {
      method: 'POST',
      headers: { ...intestazioni, 'content-type': 'application/json' },
      body: JSON.stringify({
        message: {
          subject: bozza.subject,
          body: { contentType: 'Text', content: bozza.body },
          toRecipients: bozza.to.map((indirizzo) => ({ emailAddress: { address: indirizzo } })),
        },
        saveToSentItems: true,
      }),
    })
    if (!inviata.ok) throw new Error('Outlook non ha inviato il messaggio.')
    return { providerMessageId: `graph-${Date.now()}`, threadId: threadId ?? '' }
  }

  async disconnect(): Promise<void> {
    this.token = {}
  }
}

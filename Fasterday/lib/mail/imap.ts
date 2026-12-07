import { ImapFlow } from 'imapflow'
import nodemailer from 'nodemailer'

import { estraiTesto } from './testo-email'
import type {
  BozzaEmail,
  EsitoConnessione,
  EsitoLettura,
  MailConnector,
  MessaggioEmail,
  TokenMail,
} from './connector'

/**
 * Casella qualsiasi via IMAP (lettura) e SMTP (invio).
 *
 * È la via che aggira la verifica Google: per i clienti bastano host, porta e
 * una password per le app. Il cursore è l'UID IMAP dell'ultimo messaggio letto;
 * il thread è il Message-ID del messaggio a cui rispondiamo.
 */
export class ImapSmtpConnector implements MailConnector {
  constructor(
    private readonly token: TokenMail,
    private readonly email: string,
  ) {}

  private clienteImap() {
    if (!this.token.host || !this.token.username || !this.token.password) {
      throw new Error('Configurazione IMAP incompleta.')
    }
    return new ImapFlow({
      host: this.token.host,
      port: this.token.port ?? 993,
      secure: this.token.secure !== false,
      auth: { user: this.token.username, pass: this.token.password },
      logger: false,
    })
  }

  async connect(): Promise<EsitoConnessione> {
    const client = this.clienteImap()
    await client.connect()
    try {
      return { email: this.email || this.token.username || '', scopes: ['imap', 'smtp'] }
    } finally {
      await client.logout().catch(() => undefined)
    }
  }

  async listNewMessages(sinceCursor: string | null): Promise<EsitoLettura> {
    const client = this.clienteImap()
    await client.connect()

    try {
      const inbox = await client.getMailboxLock('INBOX')
      try {
        const ultimoUid = Number(sinceCursor ?? 0)
        let intervallo: string

        if (ultimoUid > 0) {
          intervallo = `${ultimoUid + 1}:*`
        } else {
          // Senza cursore non si scarica la casella intera: ultimi 7 giorni, max 25.
          const trovati = await client.search(
            { since: new Date(Date.now() - 7 * 86_400_000) },
            { uid: true },
          )
          const elenco = Array.isArray(trovati) ? trovati : []
          intervallo = elenco.length ? elenco.slice(-25).join(',') : '1:0'
        }

        const messaggi: MessaggioEmail[] = []
        let cursor = sinceCursor

        for await (const messaggio of client.fetch(
          intervallo,
          { envelope: true, internalDate: true, uid: true, bodyStructure: true, source: true },
          { uid: true },
        )) {
          // Con `n:*` il server restituisce comunque l'ultimo: si scarta se già visto.
          if (sinceCursor && messaggio.uid <= Number(sinceCursor)) continue

          const oggetto = messaggio.envelope?.subject ?? ''
          const da = messaggio.envelope?.from?.[0]

          messaggi.push({
            providerMessageId: String(messaggio.uid),
            threadId: messaggio.envelope?.messageId ?? String(messaggio.uid),
            from: { email: da?.address ?? '', name: da?.name ?? undefined },
            to: (messaggio.envelope?.to ?? []).map((destinatario) => destinatario.address ?? ''),
            subject: oggetto,
            bodyText: estraiTesto(messaggio.source?.toString('utf8') ?? ''),
            attachments: [],
            receivedAt:
              messaggio.internalDate instanceof Date
                ? messaggio.internalDate
                : new Date(messaggio.internalDate ?? Date.now()),
          })

          cursor = String(messaggio.uid)
        }

        return { messaggi, cursor }
      } finally {
        inbox.release()
      }
    } finally {
      await client.logout().catch(() => undefined)
    }
  }

  /** Scarica il testo di un singolo messaggio (usato dal classificatore). */
  async scaricaTesto(uid: string): Promise<string> {
    const client = this.clienteImap()
    await client.connect()
    try {
      const inbox = await client.getMailboxLock('INBOX')
      try {
        for await (const messaggio of client.fetch(
          { uid: Number(uid) },
          { source: true, bodyStructure: true },
        )) {
          if (!messaggio.source) return ''
          const testo = messaggio.source.toString('utf8')
          const parti = testo.split(/\r?\n\r?\n/)
          return parti.slice(1).join('\n\n').slice(0, 5000)
        }
        return ''
      } finally {
        inbox.release()
      }
    } finally {
      await client.logout().catch(() => undefined)
    }
  }

  async getThread(threadId: string): Promise<MessaggioEmail[]> {
    const tutti = await this.listNewMessages(null)
    return tutti.messaggi.filter((messaggio) => messaggio.threadId === threadId)
  }

  async createDraft(bozza: BozzaEmail): Promise<{ providerDraftId: string }> {
    // IMAP non ha il concetto di bozza lato server: la bozza vive in Fasterday.
    return { providerDraftId: `locale-${Date.now()}-${bozza.subject.slice(0, 12)}` }
  }

  async send(bozza: BozzaEmail, threadId?: string | null) {
    if (!this.token.host || !this.token.username || !this.token.password) {
      throw new Error('Configurazione SMTP incompleta.')
    }

    const trasporto = nodemailer.createTransport({
      host: this.token.smtpHost ?? this.token.host,
      port: this.token.smtpPort ?? (this.token.port === 993 ? 465 : this.token.port ?? 465),
      secure: this.token.secure !== false,
      auth: { user: this.token.username, pass: this.token.password },
    })

    const esito = await trasporto.sendMail({
      from: this.email || this.token.username,
      to: bozza.to,
      cc: bozza.cc,
      bcc: bozza.bcc,
      subject: bozza.subject,
      text: bozza.body,
      inReplyTo: threadId ?? undefined,
      references: threadId ? [threadId] : undefined,
      attachments: bozza.attachments
        .filter((allegato) => allegato.contenuto)
        .map((allegato) => ({
          filename: allegato.filename,
          content: allegato.contenuto as Buffer,
          contentType: allegato.mimeType,
        })),
    })

    return {
      providerMessageId: esito.messageId ?? `smtp-${Date.now()}`,
      threadId: threadId ?? esito.messageId ?? '',
    }
  }

  async disconnect(): Promise<void> {
    // Niente da revocare: le credenziali si cancellano dal database.
  }
}

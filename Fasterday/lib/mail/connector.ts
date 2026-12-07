/**
 * Astrazione delle caselle email del cliente.
 *
 * Nessun provider condiviso, nessun reply-to con token: ogni utente collega la
 * propria casella e si parla direttamente con Gmail, Microsoft Graph o IMAP/SMTP.
 * Il resto dell'app conosce solo questa interfaccia, così i test usano il mock
 * e il codice di sincronizzazione non cambia da provider a provider.
 */

export type Provider = 'gmail' | 'graph' | 'imap'

export type Allegato = {
  filename: string
  mimeType: string
  size: number
  /** Identificativo presso il provider, per scaricarlo quando serve. */
  providerId?: string
  /** Contenuto pronto (es. PDF appena generato): se c'è, si allega davvero. */
  contenuto?: Buffer
}

export type MessaggioEmail = {
  providerMessageId: string
  threadId: string
  from: { email: string; name?: string }
  to: string[]
  subject: string
  bodyText: string
  attachments: Allegato[]
  receivedAt: Date
}

export type BozzaEmail = {
  to: string[]
  cc?: string[]
  bcc?: string[]
  subject: string
  body: string
  attachments: Allegato[]
}

/** Token e credenziali: si salvano sempre cifrati, mai in chiaro. */
export type TokenMail = {
  accessToken?: string
  refreshToken?: string
  expiresAt?: number
  /** IMAP/SMTP */
  username?: string
  password?: string
  host?: string
  port?: number
  smtpPort?: number
  smtpHost?: string
  secure?: boolean
}

export type EsitoConnessione = {
  email: string
  scopes: string[]
}

export type EsitoLettura = {
  messaggi: MessaggioEmail[]
  /** Cursore da ripassare alla prossima lettura: Gmail history, Graph delta, IMAP UID. */
  cursor: string | null
}

export interface MailConnector {
  /** Verifica le credenziali e restituisce indirizzo e permessi concessi. */
  connect(): Promise<EsitoConnessione>

  /** Solo i messaggi nuovi dall'ultimo cursore: non si scarica la casella intera. */
  listNewMessages(sinceCursor: string | null): Promise<EsitoLettura>

  getThread(threadId: string): Promise<MessaggioEmail[]>

  createDraft(bozza: BozzaEmail): Promise<{ providerDraftId: string }>

  /**
   * Invia dentro il thread quando c'è: Gmail usa threadId e In-Reply-To,
   * Graph usa createReply, IMAP imposta In-Reply-To/References.
   * Così il messaggio compare nella conversazione del cliente.
   */
  send(bozza: BozzaEmail, threadId?: string | null): Promise<{ providerMessageId: string; threadId: string }>

  /** Revoca i permessi e cancella i dati locali dell'account. */
  disconnect(): Promise<void>

  /** Token eventualmente rinfrescati durante l'uso: il chiamante li risalva cifrati. */
  readonly tokenAggiornato?: TokenMail
}

/** Permessi minimi chiesti a ogni provider, spiegati in italiano prima del consenso. */
export const PERMESSI: Record<Provider, { scopes: string[]; spiegazione: string }> = {
  gmail: {
    scopes: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.compose',
    ],
    spiegazione:
      'Leggiamo solo le email che arrivano per capire se sono richieste di preventivo, inviamo le risposte che approvi tu e salviamo le bozze. Non leggiamo il resto della casella e non cancelliamo nulla.',
  },
  graph: {
    scopes: ['offline_access', 'Mail.Read', 'Mail.Send', 'Mail.ReadWrite'],
    spiegazione:
      'Accediamo ai messaggi per riconoscere le richieste, inviare i preventivi che approvi e salvare le bozze. Nessun accesso a calendario, contatti o file.',
  },
  imap: {
    scopes: ['imap', 'smtp'],
    spiegazione:
      'Ci colleghiamo in sola lettura alla cartella Inbox e usiamo SMTP per inviare i preventivi che approvi. Le credenziali sono cifrate e non vengono mai mostrate.',
  },
}

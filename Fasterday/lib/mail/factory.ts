import type { MailConnector, TokenMail } from './connector'
import { GmailConnector } from './google'
import { ImapSmtpConnector } from './imap'
import { GraphConnector } from './microsoft'

/** Un solo punto in cui si sceglie il connettore giusto per una casella. */
export function creaConnettore(
  provider: 'gmail' | 'graph' | 'imap',
  token: TokenMail,
  email: string,
): MailConnector {
  if (provider === 'gmail') return new GmailConnector(token)
  if (provider === 'graph') return new GraphConnector(token)
  return new ImapSmtpConnector(token, email)
}

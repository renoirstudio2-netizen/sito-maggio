import { Mail } from 'lucide-react'

/**
 * Icone dei provider in stile iOS: piastrella "squircle" (raggio ~22%) con
 * dentro il segno del servizio. Disegnate a mano per non caricare immagini
 * esterne e per restare leggere a ogni dimensione.
 */
export function IconaProvider({
  provider,
  lato = 44,
}: {
  provider: 'gmail' | 'graph' | 'imap'
  lato?: number
}) {
  const raggio = Math.round(lato * 0.22)

  const piastrella = {
    gmail: 'bg-white',
    graph: 'bg-[#0F6CBD]',
    imap: 'bg-beige',
  }[provider]

  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center ${piastrella}`}
      style={{
        width: lato,
        height: lato,
        borderRadius: raggio,
        boxShadow: 'inset 0 0 0 1px rgba(20,20,19,0.08), 0 1px 2px rgba(20,20,19,0.08)',
      }}
    >
      {provider === 'gmail' ? (
        <svg width={lato * 0.6} height={lato * 0.6} viewBox="0 0 24 24" fill="none">
          <path d="M2.5 6.6v11h3.6v-6.9L12 14.8l5.9-4.1v6.9h3.6v-11L12 12.5 2.5 6.6Z" fill="#EA4335" />
          <path d="M2.5 6.6 12 12.5l-2.9 2L2.5 10.3V6.6Z" fill="#C5221F" opacity="0.85" />
          <path d="M21.5 6.6 12 12.5l2.9 2 6.6-4.2V6.6Z" fill="#FBBC04" opacity="0.9" />
          <path d="M6.1 17.6V10.7l5.9 4.1 5.9-4.1v6.9" stroke="#34A853" strokeWidth="0.9" opacity="0.6" />
        </svg>
      ) : null}

      {provider === 'graph' ? (
        <svg width={lato * 0.58} height={lato * 0.58} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="7.2" stroke="#FFFFFF" strokeWidth="2.4" opacity="0.95" />
          <rect x="9.2" y="7.2" width="5.6" height="9.6" rx="1" fill="#FFFFFF" opacity="0.95" />
        </svg>
      ) : null}

      {provider === 'imap' ? (
        <Mail size={Math.round(lato * 0.5)} strokeWidth={1.6} className="text-ink-2" aria-hidden />
      ) : null}
    </span>
  )
}

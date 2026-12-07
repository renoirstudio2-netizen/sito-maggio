import { Mail } from 'lucide-react'

/**
 * Icone dei provider in stile iOS: piastrella "squircle" (raggio 22% del lato).
 * Gmail e Outlook usano i loghi ufficiali ritagliati dentro la piastrella;
 * IMAP/SMTP usa una busta sul beige del design system.
 */
const IMMAGINI: Record<string, string> = {
  gmail: '/mail/gmail.png',
  graph: '/mail/outlook.png',
}

export function IconaProvider({
  provider,
  lato = 44,
}: {
  provider: 'gmail' | 'graph' | 'imap'
  lato?: number
}) {
  const raggio = Math.round(lato * 0.22)
  const immagine = IMMAGINI[provider]

  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center overflow-hidden bg-white"
      style={{
        width: lato,
        height: lato,
        borderRadius: raggio,
        boxShadow: 'inset 0 0 0 1px rgba(20,20,19,0.08), 0 1px 2px rgba(20,20,19,0.08)',
      }}
    >
      {immagine ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={immagine} alt="" className="h-full w-full object-cover" />
      ) : (
        <Mail size={Math.round(lato * 0.5)} strokeWidth={1.6} className="text-ink-2" />
      )}
    </span>
  )
}

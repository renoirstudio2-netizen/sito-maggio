import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Termini · Fasterday' }

export default function PaginaTermini() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-5 py-12 md:px-8">
      <h1 className="text-page font-medium">Termini di servizio</h1>
      <p className="mt-2 text-meta text-ink-3">Ultimo aggiornamento: dicembre 2026</p>

      <div className="mt-6 flex flex-col gap-4 text-base leading-relaxed text-ink-2">
        <section>
          <h2 className="text-card font-medium text-ink">Cos&apos;è Fasterday</h2>
          <p className="mt-1">
            Uno strumento per uffici commerciali: legge le richieste, prepara i preventivi e segue i
            richiami. Non è un servizio di posta elettronica: usa la casella che colleghi tu.
          </p>
        </section>

        <section>
          <h2 className="text-card font-medium text-ink">Responsabilità dell&apos;azienda</h2>
          <p className="mt-1">
            I preventivi preparati da Fasterday vanno controllati e approvati prima dell&apos;invio.
            L&apos;azienda risponde di prezzi, sconti e condizioni che decide di mandare al cliente.
          </p>
        </section>

        <section>
          <h2 className="text-card font-medium text-ink">Cosa non facciamo</h2>
          <p className="mt-1">
            Non inviamo email senza approvazione, salvo che l&apos;azienda accenda l&apos;autopilot
            dei follow-up. Non inventiamo prezzi: il motore li calcola dai dati dell&apos;azienda.
          </p>
        </section>

        <section>
          <h2 className="text-card font-medium text-ink">Disponibilità</h2>
          <p className="mt-1">
            Cerchiamo di restare sempre acceso, ma non garantiamo l&apos;assenza di interruzioni.
            Manutenzioni programmate vengono comunicate quando possibile.
          </p>
        </section>

        <section>
          <h2 className="text-card font-medium text-ink">Dati e recesso</h2>
          <p className="mt-1">
            Puoi esportare i tuoi dati e chiudere l&apos;account quando vuoi. Alla chiusura i dati
            vengono eliminati secondo i tempi indicati nella privacy.
          </p>
        </section>
      </div>

      <p className="mt-8 text-meta text-ink-3">
        <Link href="/privacy" className="underline decoration-ink-3 underline-offset-2">
          Informativa privacy
        </Link>
      </p>
    </main>
  )
}

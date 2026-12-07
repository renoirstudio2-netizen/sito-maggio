import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy · Fasterday' }

export default function PaginaPrivacy() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-5 py-12 md:px-8">
      <h1 className="text-page font-medium">Informativa privacy</h1>
      <p className="mt-2 text-meta text-ink-3">Ultimo aggiornamento: dicembre 2026</p>

      <div className="mt-6 flex flex-col gap-4 text-base leading-relaxed text-ink-2">
        <section>
          <h2 className="text-card font-medium text-ink">Chi tratta i dati</h2>
          <p className="mt-1">
            Fasterday tratta i dati per conto dell&apos;azienda che lo usa (il titolare del
            trattamento resta l&apos;azienda). I dati sono ospitati in Unione Europea, in Irlanda.
          </p>
        </section>

        <section>
          <h2 className="text-card font-medium text-ink">Che dati trattiamo</h2>
          <p className="mt-1">
            Le email che l&apos;azienda decide di collegare, le richieste di preventivo, i dati dei
            clienti (nome, email, contenuto della richiesta) e i preventivi preparati. Non leggiamo
            altre caselle: solo quella collegata.
          </p>
        </section>

        <section>
          <h2 className="text-card font-medium text-ink">Perché</h2>
          <p className="mt-1">
            Per leggere le richieste, preparare i preventivi, seguire le trattative e mandare i
            richiami che l&apos;azienda approva. Nessun dato è venduto o usato per pubblicità.
          </p>
        </section>

        <section>
          <h2 className="text-card font-medium text-ink">Per quanto</h2>
          <p className="mt-1">
            Il tempo scelto dall&apos;azienda nelle impostazioni (ritenzione). Passato quel periodo i
            dati vengono eliminati. L&apos;azienda può esportare o cancellare i dati di un singolo
            cliente in qualsiasi momento.
          </p>
        </section>

        <section>
          <h2 className="text-card font-medium text-ink">Intelligenza artificiale</h2>
          <p className="mt-1">
            Usiamo modelli linguistici per leggere il testo delle richieste e scrivere i messaggi.
            I prezzi, gli sconti e i margini sono calcolati dal nostro motore, mai dall&apos;AI.
          </p>
        </section>

        <section>
          <h2 className="text-card font-medium text-ink">Diritti</h2>
          <p className="mt-1">
            Accesso, correzione, cancellazione, portabilità e opposizione: si esercitano scrivendo
            all&apos;azienda che usa Fasterday, che risponde entro un mese.
          </p>
        </section>
      </div>

      <p className="mt-8 text-meta text-ink-3">
        <Link href="/termini" className="underline decoration-ink-3 underline-offset-2">
          Termini di servizio
        </Link>
      </p>
    </main>
  )
}

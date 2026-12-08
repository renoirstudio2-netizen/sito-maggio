import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { formattaEuro } from '@/lib/format'
import { caricaDaToken } from '@/lib/preventivo-vivo/link'

import { accettaPreventivo, chiediModifica } from './actions'

export const metadata: Metadata = { title: 'Preventivo · Fasterday' }

/**
 * P26 · La pagina che il cliente apre dal link nell'email.
 * Nessun dato interno: niente costi, niente margini, niente altri clienti.
 */
export default async function PaginaPreventivoPubblico({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const pubblico = await caricaDaToken(token, true)

  if (!pubblico) notFound()

  const euro = (centesimi: number) => formattaEuro(centesimi)
  const scaduto =
    pubblico.preventivo.validoFino !== null &&
    new Date(pubblico.preventivo.validoFino).getTime() < Date.now()

  return (
    <main className="mx-auto w-full max-w-[720px] px-5 py-10 md:px-8">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-meta text-ink-3">{pubblico.organizzazione.nome}</p>
          <h1 className="text-page font-medium">Preventivo v{pubblico.preventivo.versione}</h1>
        </div>
        {pubblico.preventivo.validoFino ? (
          <span
            className={`rounded-pill px-3 py-1 text-meta ${
              scaduto ? 'bg-[#FF3B30]/10 text-[#CE0B00]' : 'bg-ink/[0.06] text-ink-2'
            }`}
          >
            {scaduto
              ? 'scaduto'
              : `valido fino al ${new Date(pubblico.preventivo.validoFino).toLocaleDateString('it-IT')}`}
          </span>
        ) : null}
      </header>

      {pubblico.evento.accettato ? (
        <div className="mt-5 rounded-card border border-[#34C759]/40 bg-[#34C759]/10 p-4">
          <p className="text-card font-medium text-[#207B37]">Preventivo accettato</p>
          <p className="mt-1 text-meta text-[#207B37]">
            Grazie{pubblico.evento.nome ? `, ${pubblico.evento.nome}` : ''}. Ti ricontattiamo per
            organizzare la consegna.
          </p>
        </div>
      ) : null}

      <section className="mt-6 overflow-hidden rounded-card border border-line bg-surface">
        <table className="w-full text-base">
          <thead className="bg-ink/[0.03]">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Descrizione</th>
              <th className="px-4 py-2 text-right font-medium">Q.tà</th>
              <th className="px-4 py-2 text-right font-medium">Totale</th>
            </tr>
          </thead>
          <tbody>
            {pubblico.righe.map((riga, indice) => (
              <tr key={indice} className="border-t border-line/60">
                <td className="px-4 py-2">{riga.descrizione}</td>
                <td className="px-4 py-2 text-right tabular">{riga.quantita}</td>
                <td className="px-4 py-2 text-right tabular">{euro(riga.totaleCents)}</td>
              </tr>
            ))}
            <tr className="border-t border-line">
              <td className="px-4 py-3 font-medium" colSpan={2}>
                Totale
              </td>
              <td className="px-4 py-3 text-right tabular font-medium">
                {euro(pubblico.preventivo.totaleCents)}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {pubblico.opzioni.length ? (
        <section className="mt-4 grid gap-3 sm:grid-cols-3">
          {pubblico.opzioni.map((opzione) => (
            <article key={opzione.livello} className="rounded-card border border-line bg-surface p-4">
              <p className="text-meta text-ink-3">{opzione.nome}</p>
              <p className="tabular text-card font-medium">{euro(opzione.totaleCents)}</p>
              <p className="mt-1 text-meta text-ink-2">{opzione.perche}</p>
            </article>
          ))}
        </section>
      ) : null}


      {!pubblico.evento.accettato ? (
        <section className="mt-6 grid gap-3 md:grid-cols-2">
          <form
            action={async (formData) => {
              'use server'
              await accettaPreventivo({
                token,
                nome: String(formData.get('nome') ?? ''),
                opzione: String(formData.get('opzione') ?? 'base'),
              })
            }}
            className="rounded-card border border-line bg-surface p-4"
          >
            <p className="text-card font-medium">Accetta il preventivo</p>
            <input
              name="nome"
              required
              placeholder="Nome e cognome di chi conferma"
              className="mt-2 h-10 w-full rounded-input bg-ink/[0.04] px-3 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none"
            />
            {pubblico.opzioni.length ? (
              <select
                name="opzione"
                className="mt-2 h-10 w-full rounded-input bg-ink/[0.04] px-2 text-base text-ink focus-visible:outline-none"
              >
                <option value="base">Base</option>
                {pubblico.opzioni
                  .filter((opzione) => opzione.livello !== 'base')
                  .map((opzione) => (
                    <option key={opzione.livello} value={opzione.livello}>
                      {opzione.nome}
                    </option>
                  ))}
              </select>
            ) : null}
            <button
              type="submit"
              className="mt-3 inline-flex h-10 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
            >
              Accetta
            </button>
          </form>

          <form
            action={async (formData) => {
              'use server'
              await chiediModifica({ token, testo: String(formData.get('testo') ?? '') })
            }}
            className="rounded-card border border-line bg-surface p-4"
          >
            <p className="text-card font-medium">Chiedi una modifica</p>
            <textarea
              name="testo"
              required
              rows={4}
              placeholder="Cosa vuoi cambiare? Quantità, tempi, materiali…"
              className="mt-2 w-full rounded-input bg-ink/[0.04] p-3 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none"
            />
            <button
              type="submit"
              className="mt-3 inline-flex h-10 items-center rounded-pill border border-line bg-surface px-4 text-meta font-medium text-ink"
            >
              Invia richiesta
            </button>
          </form>
        </section>
      ) : null}

      <footer className="mt-8 text-meta text-ink-3">
        Documento generato con Fasterday. Se il pulsante non funziona, rispondi all&apos;email che
        hai ricevuto.
      </footer>
    </main>
  )
}

'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, FileSpreadsheet, Mail } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { GlassPanel } from '@/components/ui/glass-panel'
import { Campo, Input, Label } from '@/components/ui/input'
import { formattaEuro } from '@/lib/format'
import { CAMPI, type AnalisiListino, type CampoListino, type Mappatura } from '@/lib/onboarding/listino'
import { cn } from '@/lib/utils'

import {
  analizzaListino,
  caricaLogo,
  confermaListino,
  creaAzienda,
  creaRichiestaProva,
  salvaNome,
  salvaRegole,
} from '@/app/onboarding/actions'

export type DatiIniziali = {
  passo: number
  nomeUtente: string
  azienda: { ragioneSociale: string; emailRisposta: string; colorePreventivi: string; logoUrl: string | null }
  regole: {
    margineMinimo: string
    scontoVolume: string
    sogliaVolume: string
    spedizione: string
    spedizioneGratisOltre: string
    validitaGiorni: string
    pagamento: string
    resa: string
    noteLegali: string
  }
  dominioInoltro: string
}

const PASSI = ['Azienda', 'Listino', 'Regole', 'Inoltro']

function euroInCentesimi(valore: string): number {
  const numero = Number(valore.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(numero) ? Math.round(numero * 100) : 0
}

function percentualeInPuntiBase(valore: string): number {
  const numero = Number(valore.replace('%', '').replace(',', '.'))
  return Number.isFinite(numero) ? Math.round(numero * 100) : 0
}

export function Procedura({ iniziale }: { iniziale: DatiIniziali }) {
  const router = useRouter()
  const [passo, setPasso] = React.useState(iniziale.passo)
  const [errore, setErrore] = React.useState<string | null>(null)
  const [attesa, avvia] = React.useTransition()

  const [azienda, setAzienda] = React.useState(iniziale.azienda)
  const [nomeUtente, setNomeUtente] = React.useState(iniziale.nomeUtente)
  const [regole, setRegole] = React.useState(iniziale.regole)

  const [analisi, setAnalisi] = React.useState<AnalisiListino | null>(null)
  const [mappatura, setMappatura] = React.useState<Mappatura>({})
  const [fileListino, setFileListino] = React.useState<File | null>(null)
  const [importati, setImportati] = React.useState(0)
  const [provaInviata, setProvaInviata] = React.useState(false)

  function esegui(
    azione: () => Promise<{ ok: boolean; errore?: string }>,
    alTermine?: () => void,
  ) {
    setErrore(null)
    avvia(async () => {
      const esito = await azione()
      if (!esito.ok) {
        setErrore(esito.errore ?? 'Qualcosa non ha funzionato.')
        return
      }
      alTermine?.()
    })
  }

  function analizza(file: File, conMappatura?: Mappatura) {
    setErrore(null)
    avvia(async () => {
      const modulo = new FormData()
      modulo.set('listino', file)
      if (conMappatura) modulo.set('mappatura', JSON.stringify(conMappatura))

      const esito = await analizzaListino(modulo)
      if (!esito.ok || !esito.analisi) {
        setErrore(esito.errore ?? 'File non leggibile.')
        return
      }

      setFileListino(file)
      setAnalisi(esito.analisi)
      setMappatura(esito.analisi.mappatura)
    })
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[760px] flex-col justify-center gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <p className="text-meta uppercase tracking-[0.14em] text-ink-3">Configurazione</p>
        <h1 className="text-page font-medium">Prepariamo il tuo reparto commerciale</h1>
        <div className="mt-2 flex items-center gap-2">
          {PASSI.map((nome, indice) => {
            const numero = indice + 1
            const fatto = numero < passo
            const attuale = numero === passo
            return (
              <div key={nome} className="flex flex-1 items-center gap-2">
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-pill text-meta',
                    fatto || attuale ? 'bg-ink text-surface' : 'bg-ink/[0.06] text-ink-3',
                  )}
                >
                  {fatto ? <Check size={12} strokeWidth={2} aria-hidden /> : numero}
                </span>
                <span className={cn('text-meta', attuale ? 'text-ink' : 'text-ink-3')}>{nome}</span>
                {indice < PASSI.length - 1 ? <span className="h-px flex-1 bg-line" /> : null}
              </div>
            )
          })}
        </div>
      </header>

      <GlassPanel className="p-6">
        {errore ? (
          <p className="mb-4 rounded-input bg-stop/10 px-3 py-2 text-meta text-stop-ink" role="alert">
            {errore}
          </p>
        ) : null}

        {passo === 1 ? (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="text-card font-medium">La tua azienda</h2>
              <p className="text-meta text-ink-2">Come comparirai nei preventivi.</p>
            </div>

            <Campo etichetta="Il tuo nome" htmlFor="nome-utente" suggerimento="Come ti chiamiamo in home">
              <Input
                id="nome-utente"
                value={nomeUtente}
                onChange={(evento) => setNomeUtente(evento.target.value)}
                placeholder="Amine"
                autoComplete="given-name"
              />
            </Campo>

            <Campo etichetta="Ragione sociale" htmlFor="ragione">
              <Input
                id="ragione"
                value={azienda.ragioneSociale}
                onChange={(evento) => setAzienda({ ...azienda, ragioneSociale: evento.target.value })}
                placeholder="Serramenti Valsesia"
              />
            </Campo>

            <Campo
              etichetta="Email di risposta"
              htmlFor="email-risposta"
              suggerimento="Dove arrivano le risposte dei clienti"
            >
              <Input
                id="email-risposta"
                type="email"
                value={azienda.emailRisposta}
                onChange={(evento) => setAzienda({ ...azienda, emailRisposta: evento.target.value })}
                placeholder="preventivi@azienda.it"
              />
            </Campo>

            <div className="flex items-end gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="colore">Colore preventivi</Label>
                <input
                  id="colore"
                  type="color"
                  value={azienda.colorePreventivi}
                  onChange={(evento) =>
                    setAzienda({ ...azienda, colorePreventivi: evento.target.value })
                  }
                  className="h-10 w-16 cursor-pointer rounded-input border border-line bg-white/60"
                />
              </div>
              <div className="flex-1">
                <Campo etichetta="Logo" htmlFor="logo" suggerimento="PNG o SVG, massimo 2 MB">
                  <Input
                    id="logo"
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    className="pt-2"
                    onChange={(evento) => {
                      const file = evento.target.files?.[0]
                      if (!file) return
                      const modulo = new FormData()
                      modulo.set('logo', file)
                      setErrore(null)
                      avvia(async () => {
                        const esito = await caricaLogo(modulo)
                        if (!esito.ok) {
                          setErrore(esito.errore ?? 'Caricamento non riuscito.')
                          return
                        }
                        setAzienda((precedente) => ({ ...precedente, logoUrl: esito.url ?? null }))
                      })
                    }}
                  />
                </Campo>
              </div>
            </div>

            {azienda.logoUrl ? (
              <div className="flex items-center gap-3 rounded-input bg-ink/[0.04] px-3 py-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={azienda.logoUrl} alt="Logo azienda" className="h-8 w-auto object-contain" />
                <span className="text-meta text-ink-2">Logo caricato</span>
              </div>
            ) : null}

            <div className="flex justify-end">
              <Button
                caricamento={attesa}
                onClick={() =>
                  esegui(
                    async () => {
                      const nome = await salvaNome(nomeUtente)
                      if (!nome.ok) return nome
                      return creaAzienda({
                        ragioneSociale: azienda.ragioneSociale,
                        emailRisposta: azienda.emailRisposta,
                        colorePreventivi: azienda.colorePreventivi,
                      })
                    },
                    () => setPasso(2),
                  )
                }
              >
                Salva e continua <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
              </Button>
            </div>
          </div>
        ) : null}

        {passo === 2 ? (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="text-card font-medium">Carica il listino</h2>
              <p className="text-meta text-ink-2">
                Excel o CSV con codice, nome e prezzo. Le colonne vengono riconosciute da sole: puoi
                cambiarle qui sotto.
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1">
                <Campo etichetta="File listino" htmlFor="listino">
                  <Input
                    id="listino"
                    type="file"
                    accept=".csv,.xlsx,.xls,text/csv"
                    className="pt-2"
                    onChange={(evento) => {
                      const file = evento.target.files?.[0]
                      if (file) analizza(file)
                    }}
                  />
                </Campo>
              </div>
              {analisi ? (
                <div className="flex items-center gap-2 rounded-input bg-ink/[0.04] px-3 py-2 text-meta text-ink-2">
                  <FileSpreadsheet size={16} strokeWidth={1.5} aria-hidden />
                  {analisi.totaleRighe} righe valide
                </div>
              ) : null}
            </div>

            {analisi ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {CAMPI.map((campo) => (
                  <label key={campo.valore} className="flex flex-col gap-1.5">
                    <span className="text-meta text-ink-2">
                      {campo.etichetta}
                      {campo.obbligatorio ? <span className="text-stop-ink"> *</span> : null}
                    </span>
                    <select
                      value={mappatura[campo.valore] ?? ''}
                      onChange={(evento) => {
                        const nuova: Mappatura = { ...mappatura }
                        const valore = evento.target.value
                        if (valore) nuova[campo.valore as CampoListino] = valore
                        else delete nuova[campo.valore as CampoListino]
                        setMappatura(nuova)
                        if (fileListino) analizza(fileListino, nuova)
                      }}
                      className="h-10 rounded-input bg-ink/[0.04] px-2 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      <option value="">— non importare —</option>
                      {analisi.colonne.map((colonna) => (
                        <option key={colonna} value={colonna}>
                          {colonna}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            ) : null}

            {analisi ? (
              <>
                <div className="overflow-x-auto rounded-input border border-line">
                  <table className="w-full text-left text-meta">
                    <thead className="bg-ink/[0.04] text-ink-2">
                      <tr>
                        <th className="px-3 py-2 font-medium">Codice</th>
                        <th className="px-3 py-2 font-medium">Nome</th>
                        <th className="px-3 py-2 font-medium">Unità</th>
                        <th className="px-3 py-2 text-right font-medium">Prezzo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analisi.righe.slice(0, 10).map((riga) => (
                        <tr key={riga.sku} className="border-t border-line">
                          <td className="px-3 py-2 text-ink">{riga.sku}</td>
                          <td className="px-3 py-2 text-ink-2">{riga.nome}</td>
                          <td className="px-3 py-2 text-ink-3">{riga.unita}</td>
                          <td className="tabular px-3 py-2 text-right text-ink">
                            {formattaEuro(riga.prezzoCentesimi)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {analisi.nonValide.length ? (
                  <div className="rounded-input bg-attenzione/10 px-3 py-2 text-meta text-attenzione-ink">
                    <p className="font-medium">{analisi.nonValide.length} righe da sistemare</p>
                    <ul className="mt-1 list-inside list-disc">
                      {analisi.nonValide.slice(0, 5).map((problema) => (
                        <li key={`${problema.riga}-${problema.motivo}`}>
                          riga {problema.riga}: {problema.motivo}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            ) : null}

            {importati > 0 ? (
              <p className="text-meta text-ok-ink">{importati} prezzi importati.</p>
            ) : null}

            <div className="flex items-center justify-between">
              <Button variante="fantasma" onClick={() => setPasso(1)}>
                Indietro
              </Button>
              <Button
                caricamento={attesa}
                disabled={!analisi || analisi.righe.length === 0}
                onClick={() =>
                  esegui(
                    async () => {
                      if (!analisi) return { ok: false, errore: 'Carica prima un listino.' }
                      const esito = await confermaListino({ righe: analisi.righe })
                      if (esito.ok && esito.importati) setImportati(esito.importati)
                      return esito
                    },
                    () => setPasso(3),
                  )
                }
              >
                Importa e continua <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
              </Button>
            </div>
          </div>
        ) : null}

        {passo === 3 ? (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="text-card font-medium">Regole e condizioni</h2>
              <p className="text-meta text-ink-2">
                Sono i numeri che il motore dei prezzi userà. L&apos;AI non li tocca mai.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Campo etichetta="Margine minimo (%)" htmlFor="margine">
                <Input
                  id="margine"
                  inputMode="decimal"
                  value={regole.margineMinimo}
                  onChange={(evento) => setRegole({ ...regole, margineMinimo: evento.target.value })}
                  placeholder="15"
                />
              </Campo>
              <Campo etichetta="Sconto quantità (%)" htmlFor="sconto">
                <Input
                  id="sconto"
                  inputMode="decimal"
                  value={regole.scontoVolume}
                  onChange={(evento) => setRegole({ ...regole, scontoVolume: evento.target.value })}
                  placeholder="7"
                />
              </Campo>
              <Campo etichetta="Da quanti pezzi" htmlFor="soglia">
                <Input
                  id="soglia"
                  inputMode="numeric"
                  value={regole.sogliaVolume}
                  onChange={(evento) => setRegole({ ...regole, sogliaVolume: evento.target.value })}
                  placeholder="10"
                />
              </Campo>
              <Campo etichetta="Spedizione (€)" htmlFor="spedizione">
                <Input
                  id="spedizione"
                  inputMode="decimal"
                  value={regole.spedizione}
                  onChange={(evento) => setRegole({ ...regole, spedizione: evento.target.value })}
                  placeholder="90"
                />
              </Campo>
              <Campo etichetta="Spedizione gratis oltre (€)" htmlFor="spedizione-gratis">
                <Input
                  id="spedizione-gratis"
                  inputMode="decimal"
                  value={regole.spedizioneGratisOltre}
                  onChange={(evento) =>
                    setRegole({ ...regole, spedizioneGratisOltre: evento.target.value })
                  }
                  placeholder="5000"
                />
              </Campo>
              <Campo etichetta="Validità preventivo (giorni)" htmlFor="validita">
                <Input
                  id="validita"
                  inputMode="numeric"
                  value={regole.validitaGiorni}
                  onChange={(evento) => setRegole({ ...regole, validitaGiorni: evento.target.value })}
                  placeholder="30"
                />
              </Campo>
            </div>

            <Campo etichetta="Termini di pagamento" htmlFor="pagamento">
              <Input
                id="pagamento"
                value={regole.pagamento}
                onChange={(evento) => setRegole({ ...regole, pagamento: evento.target.value })}
                placeholder="Bonifico 30 giorni data fattura"
              />
            </Campo>

            <Campo etichetta="Resa e consegna" htmlFor="resa">
              <Input
                id="resa"
                value={regole.resa}
                onChange={(evento) => setRegole({ ...regole, resa: evento.target.value })}
                placeholder="Franco nostro stabilimento, 15 giorni lavorativi"
              />
            </Campo>

            <Campo etichetta="Note legali" htmlFor="note-legali">
              <textarea
                id="note-legali"
                value={regole.noteLegali}
                onChange={(evento) => setRegole({ ...regole, noteLegali: evento.target.value })}
                rows={3}
                placeholder="Prezzi IVA esclusa. Posa esclusa salvo indicazione."
                className="w-full rounded-input bg-ink/[0.04] px-3 py-2 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              />
            </Campo>

            <div className="flex items-center justify-between">
              <Button variante="fantasma" onClick={() => setPasso(2)}>
                Indietro
              </Button>
              <Button
                caricamento={attesa}
                onClick={() =>
                  esegui(
                    () =>
                      salvaRegole({
                        margineMinimoBps: percentualeInPuntiBase(regole.margineMinimo),
                        scontoVolumeBps: percentualeInPuntiBase(regole.scontoVolume),
                        sogliaVolume: Number(regole.sogliaVolume || 10),
                        spedizioneCents: euroInCentesimi(regole.spedizione),
                        spedizioneGratisOltreCents: euroInCentesimi(regole.spedizioneGratisOltre),
                        validitaGiorni: Number(regole.validitaGiorni || 30),
                        pagamento: regole.pagamento,
                        resa: regole.resa,
                        noteLegali: regole.noteLegali,
                      }),
                    () => setPasso(4),
                  )
                }
              >
                Salva e continua <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
              </Button>
            </div>
          </div>
        ) : null}

        {passo === 4 ? (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="text-card font-medium">Inoltro delle richieste</h2>
              <p className="text-meta text-ink-2">
                Inoltra a questo indirizzo le email dei clienti: diventano opportunità da sole.
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-input bg-ink/[0.04] px-4 py-3">
              <Mail size={16} strokeWidth={1.5} className="text-ink-2" aria-hidden />
              <code className="text-card text-ink">{iniziale.dominioInoltro}</code>
            </div>

            <ol className="flex list-inside list-decimal flex-col gap-1.5 text-meta text-ink-2">
              <li>Apri la casella del tuo ufficio commerciale.</li>
              <li>Crea un inoltro automatico verso l&apos;indirizzo qui sopra.</li>
              <li>Lascia attivo l&apos;inoltro: le risposte restano nella tua casella.</li>
            </ol>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variante="secondario"
                caricamento={attesa}
                onClick={() =>
                  esegui(() => creaRichiestaProva(), () => setProvaInviata(true))
                }
              >
                Invia una richiesta di prova
              </Button>
              {provaInviata ? (
                <span className="text-meta text-ok-ink">Richiesta di prova creata.</span>
              ) : null}
            </div>

            <div className="flex items-center justify-between border-t border-line pt-4">
              <Button variante="fantasma" onClick={() => setPasso(3)}>
                Indietro
              </Button>
              <Button onClick={() => router.push('/')}>
                Portami in home <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
              </Button>
            </div>
          </div>
        ) : null}
      </GlassPanel>

      <p className="text-center text-meta text-ink-3">
        Ogni passo viene salvato: puoi interrompere e riprendere da qui.
      </p>
    </main>
  )
}

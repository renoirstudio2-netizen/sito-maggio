'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Paperclip, Send, Sparkles, Undo2, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Campo, Input } from '@/components/ui/input'
import { formattaEuro } from '@/lib/format'

import { inviaOra, preparaBozza, riscrivi } from '@/app/(app)/quotes/[id]/compose/actions'

type ChipCampo = 'a' | 'cc' | 'bcc'

export function Composer({
  quoteId,
  casella,
  numero,
  cliente,
  emailCliente,
  totale,
  bozzaIniziale,
}: {
  quoteId: string
  casella: string
  numero: string
  cliente: string
  emailCliente: string | null
  totale: number
  bozzaIniziale: { id: string; oggetto: string; testo: string; a: string[] } | null
}) {
  const router = useRouter()
  const [attesa, avvia] = React.useTransition()
  const [errore, setErrore] = React.useState<string | null>(null)
  const [avviso, setAvviso] = React.useState<string | null>(null)

  const [a, setA] = React.useState<string[]>(bozzaIniziale?.a?.length ? bozzaIniziale.a : emailCliente ? [emailCliente] : [])
  const [cc, setCc] = React.useState<string[]>([])
  const [bcc, setBcc] = React.useState<string[]>([])
  const [oggetto, setOggetto] = React.useState(bozzaIniziale?.oggetto ?? `Preventivo ${numero}`)
  const [testo, setTesto] = React.useState(bozzaIniziale?.testo ?? '')
  const [istruzione, setIstruzione] = React.useState('')
  const [menuAperto, setMenuAperto] = React.useState(false)

  const [draftId, setDraftId] = React.useState<string | null>(bozzaIniziale?.id ?? null)
  const [istantanea, setIstantanea] = React.useState<{ oggetto: string; testo: string } | null>(null)

  function aggiungi(campo: ChipCampo, valore: string) {
    const indirizzo = valore.trim().replace(/[,;]$/, '')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(indirizzo)) return
    const imposta = campo === 'a' ? setA : campo === 'cc' ? setCc : setBcc
    imposta((precedenti) => (precedenti.includes(indirizzo) ? precedenti : [...precedenti, indirizzo]))
  }

  function togli(campo: ChipCampo, indirizzo: string) {
    const imposta = campo === 'a' ? setA : campo === 'cc' ? setCc : setBcc
    imposta((precedenti) => precedenti.filter((esistente) => esistente !== indirizzo))
  }

  function genera() {
    setErrore(null)
    avvia(async () => {
      const esito = await preparaBozza(quoteId)
      if (!esito.ok) return setErrore(esito.errore ?? 'Bozza non generata.')
      setDraftId(esito.draftId ?? null)
      setOggetto(esito.oggetto ?? oggetto)
      setTesto(esito.testo ?? '')
      if (esito.a?.length) setA(esito.a)
    })
  }

  function aiutami() {
    setErrore(null)
    setAvviso(null)
    avvia(async () => {
      const esito = await riscrivi(quoteId, istruzione, testo)
      if (!esito.ok) return setErrore(esito.errore ?? 'Riscrittura non riuscita.')
      if ('testo' in esito && esito.testo) {
        setIstantanea({ oggetto, testo })
        setTesto(esito.testo)
        setAvviso('Testo riscritto. Puoi annullare con «Ripristina».')
        setIstruzione('')
      }
    })
  }

  function invia() {
    setErrore(null)
    setAvviso(null)
    setMenuAperto(false)
    avvia(async () => {
      const esito = await inviaOra({ quoteId, draftId, a, cc, bcc, oggetto, testo })
      if (!esito.ok) return setErrore(esito.errore ?? 'Invio non riuscito.')
      router.push(`/quotes/${quoteId}`)
      router.refresh()
    })
  }

  const campi: Array<{ campo: ChipCampo; etichetta: string; valori: string[] }> = [
    { campo: 'a', etichetta: 'A', valori: a },
    { campo: 'cc', etichetta: 'Cc', valori: cc },
    { campo: 'bcc', etichetta: 'Bcc', valori: bcc },
  ]

  return (
    <div className="mt-5 flex flex-col gap-3">
      {errore ? (
        <p className="rounded-input bg-stop/10 px-3 py-2 text-meta text-stop-ink" role="alert">
          {errore}
        </p>
      ) : null}
      {avviso ? (
        <p className="rounded-input bg-ok/10 px-3 py-2 text-meta text-ok-ink" role="status">
          {avviso}
        </p>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-meta text-ink-3">
              Da <span className="text-ink">{casella}</span> · cliente {cliente} ·{' '}
              <span className="tabular">{formattaEuro(totale)}</span>
            </p>
            <Button variante="secondario" onClick={genera} caricamento={attesa && testo === ''}>
              <Sparkles size={16} strokeWidth={1.5} aria-hidden />
              {testo ? 'Rigenera da zero' : 'Genera con l’AI'}
            </Button>
          </div>

          {campi.map(({ campo, etichetta, valori }) => (
            <div key={campo} className="flex flex-wrap items-center gap-2">
              <span className="w-8 text-meta text-ink-2">{etichetta}</span>
              {valori.map((indirizzo) => (
                <span
                  key={indirizzo}
                  className="inline-flex items-center gap-1.5 rounded-pill bg-ink/[0.06] px-2.5 py-1 text-meta text-ink"
                >
                  {indirizzo}
                  <button
                    type="button"
                    onClick={() => togli(campo, indirizzo)}
                    aria-label={`Togli ${indirizzo}`}
                    className="text-ink-3 hover:text-stop-ink"
                  >
                    <X size={12} strokeWidth={2} aria-hidden />
                  </button>
                </span>
              ))}
              <input
                type="email"
                placeholder={campo === 'a' ? 'aggiungi destinatario…' : 'aggiungi…'}
                aria-label={`Aggiungi ${etichetta}`}
                onKeyDown={(evento) => {
                  if (evento.key === 'Enter' || evento.key === ',' || evento.key === ';') {
                    evento.preventDefault()
                    aggiungi(campo, evento.currentTarget.value)
                    evento.currentTarget.value = ''
                  }
                }}
                onBlur={(evento) => {
                  aggiungi(campo, evento.target.value)
                  evento.target.value = ''
                }}
                className="min-w-[180px] flex-1 bg-transparent py-1 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none"
              />
            </div>
          ))}

          <Campo etichetta="Oggetto" htmlFor="oggetto">
            <Input id="oggetto" value={oggetto} onChange={(evento) => setOggetto(evento.target.value)} />
          </Campo>

          <div className="flex flex-col gap-2">
            <label htmlFor="corpo" className="text-meta font-medium text-ink">
              Messaggio
            </label>
            <textarea
              id="corpo"
              value={testo}
              onChange={(evento) => setTesto(evento.target.value)}
              rows={12}
              placeholder="Scrivi il messaggio, oppure generalo con l’AI…"
              className="w-full rounded-input bg-ink/[0.04] px-3 py-2 text-base leading-relaxed text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/quotes/${quoteId}/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-pill bg-ink/[0.06] px-3 py-1.5 text-meta text-ink"
            >
              <FileText size={14} strokeWidth={1.5} aria-hidden />
              preventivo-{numero.replace('/', '-')}.pdf
            </a>
            <span className="inline-flex items-center gap-1.5 px-2 py-1 text-meta text-ink-3">
              <Paperclip size={14} strokeWidth={1.5} aria-hidden /> allegato all’invio
            </span>
          </div>

          <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
            <div className="min-w-[220px] flex-1">
              <Campo
                etichetta="Aiutami a scrivere"
                htmlFor="istruzione"
                suggerimento="Es. «più breve», «più formale», «ricorda i tempi di consegna»"
              >
                <Input
                  id="istruzione"
                  value={istruzione}
                  onChange={(evento) => setIstruzione(evento.target.value)}
                  placeholder="Cosa vuoi cambiare?"
                />
              </Campo>
            </div>
            <Button
              variante="secondario"
              onClick={aiutami}
              disabled={!istruzione.trim()}
              caricamento={attesa}
            >
              <Sparkles size={16} strokeWidth={1.5} aria-hidden /> Riscrivi
            </Button>
            {istantanea ? (
              <Button
                variante="fantasma"
                onClick={() => {
                  setOggetto(istantanea.oggetto)
                  setTesto(istantanea.testo)
                  setIstantanea(null)
                  setAvviso('Testo ripristinato.')
                }}
              >
                <Undo2 size={16} strokeWidth={1.5} aria-hidden /> Ripristina
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          variante="fantasma"
          onClick={() => {
            setTesto('')
            setOggetto(`Preventivo ${numero}`)
          }}
          disabled={!testo}
        >
          Annulla
        </Button>

        <div className="relative">
          <Button
            onClick={() => setMenuAperto((aperto) => !aperto)}
            caricamento={attesa}
            disabled={!a.length}
          >
            <Send size={16} strokeWidth={1.5} aria-hidden /> Invia
          </Button>

          {menuAperto ? (
            <div className="glass absolute right-0 z-10 mt-2 w-[280px] overflow-hidden rounded-card p-1">
              <button
                type="button"
                onClick={invia}
                className="flex w-full flex-col items-start rounded-input px-3 py-2 text-left hover:bg-white/70"
              >
                <span className="text-base text-ink">Invia ora</span>
                <span className="text-meta text-ink-3">dalla tua casella, nello stesso thread</span>
              </button>
              <button
                type="button"
                disabled
                className="flex w-full flex-col items-start rounded-input px-3 py-2 text-left opacity-50"
              >
                <span className="text-base text-ink">Pianifica</span>
                <span className="text-meta text-ink-3">arriva con i follow-up (P11)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuAperto(false)
                  setAvviso('Bozza salvata: la ritrovi qui, invariata.')
                }}
                className="flex w-full flex-col items-start rounded-input px-3 py-2 text-left hover:bg-white/70"
              >
                <span className="text-base text-ink">Salva come bozza</span>
                <span className="text-meta text-ink-3">resta in Fasterday, non nella casella</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

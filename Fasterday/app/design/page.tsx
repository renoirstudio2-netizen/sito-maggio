import type { Metadata } from 'next'
import { Inbox, Paperclip, Search, Send, Sparkles } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { GlassPanel } from '@/components/ui/glass-panel'
import { Campo, Input } from '@/components/ui/input'
import { fontInUso } from '@/lib/font-ui-aeonik'
import { formattaEuro, formattaPuntiBase } from '@/lib/format'

export const metadata: Metadata = { title: 'Design system · Fasterday' }

const token = [
  { nome: '--bg', valore: '#FAFAF9', nota: 'sfondo app', classe: 'bg-bg' },
  { nome: '--beige', valore: '#EDE8E4', nota: 'accento: sidebar, fasce', classe: 'bg-beige' },
  { nome: '--ink', valore: '#141413', nota: 'testo e bottoni', classe: 'bg-ink' },
  { nome: '--glass', valore: 'rgba(255,255,255,0.62)', nota: 'card e pannelli', classe: 'bg-glass' },
  { nome: '--ok', valore: '#34C759', nota: 'semaforo verde', classe: 'bg-ok' },
  { nome: '--attenzione', valore: '#FF9500', nota: 'semaforo giallo', classe: 'bg-attenzione' },
  { nome: '--stop', valore: '#FF3B30', nota: 'semaforo rosso', classe: 'bg-stop' },
]

function Sezione({
  titolo,
  descrizione,
  children,
}: {
  titolo: string
  descrizione?: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-page font-medium">{titolo}</h2>
        {descrizione ? <p className="text-meta text-ink-2">{descrizione}</p> : null}
      </div>
      {children}
    </section>
  )
}

export default function PaginaDesign() {
  return (
    <main className="mx-auto flex w-full max-w-[980px] flex-col gap-12 px-6 py-12">
      <header className="flex flex-col gap-3">
        <p className="text-meta uppercase tracking-[0.14em] text-ink-3">Design system</p>
        <h1 className="text-hero font-medium">Fasterday</h1>
        <p className="max-w-[62ch] text-base text-ink-2">
          Riferimento visivo: Legora. Pulito, sobrio, molto Apple. Font in uso:{' '}
          <strong>{fontInUso}</strong>, lo stesso del sito. Sfondo #FAFAF9, il beige #EDE8E4 è
          accento (sidebar e fasce), ogni superficie sopra lo sfondo è vetro.
        </p>
      </header>

      <Sezione titolo="Colori" descrizione="Token su :root, mappati in tailwind.config.ts.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {token.map((t) => (
            <Card key={t.nome} className="overflow-hidden">
              <div className={`h-16 w-full border-b border-line ${t.classe}`} />
              <div className="flex flex-col gap-0.5 p-3">
                <code className="text-meta text-ink">{t.nome}</code>
                <span className="tabular text-meta text-ink-3">{t.valore}</span>
                <span className="text-meta text-ink-2">{t.nota}</span>
              </div>
            </Card>
          ))}
        </div>
      </Sezione>

      <Sezione titolo="Tipografia" descrizione="Pesi 400 e 500, mai bold. Scala 12 / 13 / 15 / 20 / 28.">
        <Card>
          <CardContent className="flex flex-col gap-4">
            <p className="text-hero">28px · saluto in home</p>
            <p className="text-page">20px · titolo pagina (massimo)</p>
            <p className="text-card">15px · titolo card</p>
            <p className="text-base">13px · testo base e UI</p>
            <p className="text-meta text-ink-2">12px · meta e label</p>
            <div className="flex flex-wrap items-baseline gap-6 border-t border-line pt-4">
              <span className="text-base font-normal">400 regolare</span>
              <span className="text-base font-medium">500 medium</span>
              <span className="tabular text-base">{formattaEuro(2088000)}</span>
              <span className="tabular text-base">{formattaPuntiBase(1240)}</span>
            </div>
          </CardContent>
        </Card>
      </Sezione>

      <Sezione titolo="Bottoni" descrizione="Primario pill ink, altezza 40. Secondario surface con bordo.">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Approva e invia</Button>
          <Button variante="secondario">Salva bozza</Button>
          <Button variante="fantasma">Annulla</Button>
          <Button variante="icona" aria-label="Invia">
            <Send size={16} strokeWidth={1.5} aria-hidden />
          </Button>
          <Button variante="iconaTenue" aria-label="Cerca">
            <Search size={16} strokeWidth={1.5} aria-hidden />
          </Button>
          <Button caricamento>Invio…</Button>
          <Button disabled>Disabilitato</Button>
        </div>
      </Sezione>

      <Sezione titolo="Campi" descrizione="Altezza 40, sfondo rgba(20,20,19,0.04), focus ring 2px ink.">
        <Card>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <Campo etichetta="Email" htmlFor="email">
              <Input id="email" type="email" placeholder="tu@azienda.it" />
            </Campo>
            <Campo etichetta="Cliente" htmlFor="cliente" suggerimento="Dal dominio email se possibile">
              <Input id="cliente" placeholder="Falegnameria Rossi" />
            </Campo>
            <Campo etichetta="Quantità" htmlFor="quantita" errore="Inserisci un numero intero">
              <Input id="quantita" inputMode="numeric" defaultValue="12,5" />
            </Campo>
            <Campo etichetta="Ricerca" htmlFor="ricerca">
              <Input id="ricerca" placeholder="Cerca un articolo…" />
            </Campo>
          </CardContent>
        </Card>
      </Sezione>

      <Sezione titolo="Chip e semaforo" descrizione="Sempre pill, sfondo al 10% del colore.">
        <div className="flex flex-wrap items-center gap-2">
          <Chip>Neutro</Chip>
          <Chip tono="ok" punto>
            Verde
          </Chip>
          <Chip tono="attenzione" punto>
            Giallo
          </Chip>
          <Chip tono="stop" punto>
            Rosso
          </Chip>
          <Badge semaforo="verde" />
          <Badge semaforo="giallo" />
          <Badge semaforo="rosso" />
          <Badge semaforo="verde" etichetta="Margine 18%" />
        </div>
      </Sezione>

      <Sezione titolo="Card" descrizione="Vetro sopra lo sfondo: radius 20, blur 28px, bordo bianco.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Nuove richieste</CardTitle>
              <CardDescription>Da leggere oggi</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="tabular text-hero">4</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Preventivi da approvare</CardTitle>
              <CardDescription>Pronti, aspettano te</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="tabular text-hero">2</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Offerte aperte</CardTitle>
              <CardDescription>Pipeline attiva</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="tabular text-hero">{formattaEuro(1845000)}</p>
            </CardContent>
          </Card>
        </div>
      </Sezione>

      <Sezione titolo="Pannello di vetro" descrizione="Home e onboarding: vetro su sfondo caldo.">
        <GlassPanel className="p-4">
          <div className="flex items-center gap-2">
            <Sparkles size={16} strokeWidth={1.5} className="text-ink-2" aria-hidden />
            <p className="text-base text-ink-2">Chiedi al tuo commerciale…</p>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tono="neutro">
                <Inbox size={16} strokeWidth={1.5} aria-hidden /> Richieste
              </Chip>
              <Chip tono="neutro">Preventivi</Chip>
              <Chip tono="neutro">Clienti</Chip>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-pill text-ink-3">
                <Paperclip size={16} strokeWidth={1.5} aria-hidden />
              </span>
            </div>
            <Button variante="icona" aria-label="Invia">
              <Send size={16} strokeWidth={1.5} aria-hidden />
            </Button>
          </div>
        </GlassPanel>
      </Sezione>

      <Sezione titolo="Accento beige" descrizione="Il beige non è sfondo: è la fascia laterale, la sidebar.">
        <div className="flex overflow-hidden rounded-card border border-line">
          <div className="flex w-[196px] shrink-0 flex-col gap-1 bg-beige p-3">
            <p className="px-2 py-1 text-meta uppercase tracking-[0.12em] text-ink-3">Fasterday</p>
            {['Home', 'Richieste', 'Preventivi', 'Pipeline'].map((voce, i) => (
              <span
                key={voce}
                className={
                  i === 0
                    ? 'rounded-input bg-white/70 px-2 py-1.5 text-base font-medium text-ink'
                    : 'rounded-input px-2 py-1.5 text-base text-ink-2'
                }
              >
                {voce}
              </span>
            ))}
          </div>
          <div className="flex-1 bg-bg p-4">
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Contenuto su sfondo chiaro</CardTitle>
                <CardDescription>Card di vetro, sidebar beige</CardDescription>
              </CardHeader>
            </Card>
          </div>
        </div>
      </Sezione>

      <footer className="border-t border-line pt-6 text-meta text-ink-3">
        Movimento 160ms ease-out · radius 12 input e bottoni, 20 card, 999 pill · icone Lucide 16px
        stroke 1.5 · niente gradienti colorati, niente ombre dure.
      </footer>
    </main>
  )
}

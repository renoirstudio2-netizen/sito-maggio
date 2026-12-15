import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Check, Shield, Zap, Users, Lock } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export const metadata: Metadata = {
  title: 'Renoir x NTS: AI operativa per l’industria alimentare',
  description: 'Intelligenza artificiale per produttori alimentari italiani',
}

export default function PaginaNts() {
  return (
    <main className="min-h-dvh bg-bg">
      <section className="relative overflow-hidden bg-beige py-20 md:py-32">
        <div className="mx-auto w-full max-w-[1100px] px-5 md:px-8">
          <div className="max-w-[720px]">
            <h1 className="text-hero font-medium tracking-tight md:text-[42px]">
              Renoir x NTS: AI operativa per l'industria alimentare
            </h1>
            <p className="mt-4 text-lg text-ink-2 md:text-xl">
              Cinque kit, una sola base. L'intelligenza artificiale che parla la lingua del food.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg">
                Partiamo da un pilota
                <ArrowRight size={16} strokeWidth={1.5} className="ml-1.5" />
              </Button>
              <Button variant="secondario" size="lg">
                Scopri i kit
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="mx-auto w-full max-w-[1100px] px-5 md:px-8">
          <div className="mx-auto max-w-[720px]">
            <h2 className="text-page font-medium">I dati ci sono. Sono solo in troppi posti diversi.</h2>
            <p className="mt-4 text-base text-ink-2">
              Listini, email, CRM, ERP. Ogni reparto ha il suo sistema, ma nessuno vede il quadro completo.
              Renoir collega tutto e ti dà una vista unica.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              { icon: Zap, titolo: 'Listino sempre aggiornato', descr: 'Niente più Excel frazionati. Un unico listino centrale.' },
              { icon: Users, titolo: 'Richieste automatiche', descr: 'Le email diventano preventivi in pochi secondi.' },
              { icon: Shield, titolo: 'Margini sotto controllo', descr: 'Il sistema calcola sconti e margini in tempo reale.' },
            ].map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.titolo} className="h-full">
                  <CardContent className="flex flex-col gap-3 p-6">
                    <Icon size={24} strokeWidth={1.5} className="text-ink" />
                    <h3 className="text-card font-medium">{item.titolo}</h3>
                    <p className="text-meta text-ink-2">{item.descr}</p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      </section>

      <section className="bg-beige py-16 md:py-24">
        <div className="mx-auto w-full max-w-[1100px] px-5 md:px-8">
          <div className="mx-auto max-w-[720px]">
            <h2 className="text-page font-medium">Un ingegnere dentro la tua azienda, non un ticket di assistenza.</h2>
            <p className="mt-4 text-base text-ink-2">
              Renoir non è un software: è un sistema che impara come lavori e si adatta. Setup una tantum,
              poi ti segue ogni giorno.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <Card>
              <CardContent className="flex flex-col gap-3 p-6">
                <h3 className="text-card font-medium">Setup una tantum</h3>
                <p className="text-meta text-ink-2">
                  Insieme importiamo listini, regole e processi. In 2-3 settimane sei operativo.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex flex-col gap-3 p-6">
                <h3 className="text-card font-medium">Abbonamento annuale</h3>
                <p className="text-meta text-ink-2">
                  Un canone fisso che include aggiornamenti, supporto e nuove funzionalità.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="mx-auto w-full max-w-[1100px] px-5 md:px-8">
          <div className="mx-auto max-w-[720px]">
            <h2 className="text-page font-medium">Cinque kit, scelti per reparto.</h2>
            <p className="mt-4 text-base text-ink-2">
              Ogni kit risolve un problema specifico. Li puoi attivare singolarmente o tutti insieme.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[
              { nome: 'Commerciale', descr: 'Richieste, preventivi, follow-up' },
              { nome: 'Produzione', descr: 'Ordini, capacità, pianificazione' },
              { nome: 'Logistica', descr: 'Magazzino, spedizioni, resi' },
              { nome: 'Amministrazione', descr: 'Fatture, incassi, scadenze' },
              { nome: 'Qualità', descr: 'Traceability, certificazioni, audit' },
            ].map((kit) => (
              <Card key={kit.nome} className="h-full">
                <CardContent className="flex flex-col gap-2 p-5">
                  <h3 className="text-card font-medium">{kit.nome}</h3>
                  <p className="text-meta text-ink-2">{kit.descr}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-beige py-16 md:py-24">
        <div className="mx-auto w-full max-w-[1100px] px-5 md:px-8">
          <div className="mx-auto max-w-[720px]">
            <h2 className="text-page font-medium">I dati restano tuoi.</h2>
            <p className="mt-4 text-base text-ink-2">
              Ospitiamo tutto in Unione Europea. Nessun dato esce dai confini comunitari.
              Puoi esportare o cancellare tutto quando vuoi.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap gap-6">
            {[
              'Ospitato in UE',
              'Niente vendita dati',
              'Esportazione completa',
              'Cancellazione on-demand',
            ].map((voce) => (
              <div key={voce} className="flex items-center gap-2">
                <Check size={16} strokeWidth={1.5} className="text-ok" />
                <span className="text-base text-ink-2">{voce}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="mx-auto w-full max-w-[1100px] px-5 md:px-8">
          <div className="mx-auto max-w-[720px] text-center">
            <h2 className="text-page font-medium">Prima di partire.</h2>
            <p className="mt-4 text-base text-ink-2">
              Non serve installare nulla. Ti connettiamo ai sistemi che hai già.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              { step: '01', titolo: 'Analisi', descr: 'Guardiamo come lavori oggi' },
              { step: '02', titolo: 'Setup', descr: 'Importiamo listini e regole' },
              { step: '03', titolo: 'Pilota', descr: 'Partiamo con un reparto' },
            ].map((fase) => (
              <Card key={fase.step} className="h-full">
                <CardContent className="flex flex-col gap-3 p-6">
                  <span className="text-hero font-medium text-ink-3">{fase.step}</span>
                  <h3 className="text-card font-medium">{fase.titolo}</h3>
                  <p className="text-meta text-ink-2">{fase.descr}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-beige py-16 md:py-24">
        <div className="mx-auto w-full max-w-[720px] px-5 md:px-8 text-center">
          <h2 className="text-page font-medium">Partiamo da un pilota.</h2>
          <p className="mt-4 text-base text-ink-2">
            Inizia con un reparto, vedi i risultati, poi estendi al resto dell'azienda.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button size="lg">
              Richiedi una demo
              <ArrowRight size={16} strokeWidth={1.5} className="ml-1.5" />
            </Button>
            <Button variant="secondario" size="lg">
              Parla con noi
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t border-line py-8">
        <div className="mx-auto w-full max-w-[1100px] px-5 md:px-8">
          <div className="flex flex-wrap justify-between gap-4">
            <p className="text-meta text-ink-3">© 2026 Renoir x NTS</p>
            <div className="flex flex-wrap gap-4">
              <Link href="/privacy" className="text-meta text-ink-3 underline decoration-ink-3 underline-offset-2">
                Privacy
              </Link>
              <Link href="/termini" className="text-meta text-ink-3 underline decoration-ink-3 underline-offset-2">
                Termini
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </main>
  )
}

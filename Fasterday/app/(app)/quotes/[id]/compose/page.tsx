import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { Composer } from '@/components/quotes/composer'
import { Card, CardContent } from '@/components/ui/card'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { datiPreventivo } from '@/lib/pdf/dati'

export const metadata: Metadata = { title: 'Componi email · Fasterday' }

export default async function PaginaComposer({ params }: { params: Promise<{ id: string }> }) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const { id } = await params
  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const preventivo = await datiPreventivo(id, org)
  if (!preventivo) notFound()

  const [{ data: casella }, { data: bozza }] = await Promise.all([
    supabase
      .from('mail_accounts')
      .select('email, provider, status')
      .eq('organization_id', org)
      .eq('user_id', sessione.utente.id)
      .eq('status', 'active')
      .order('created_at')
      .limit(1)
      .maybeSingle(),
    supabase
      .from('email_drafts')
      .select('id, subject, body, to_emails, status')
      .eq('quote_id', id)
      .eq('organization_id', org)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  return (
    <main className="mx-auto w-full max-w-[900px] px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-center gap-3">
        <Link href={`/quotes/${id}`} className="text-meta text-ink-3 hover:text-ink">
          ← Preventivo
        </Link>
        <h1 className="text-page font-medium">Componi email</h1>
      </header>

      {!casella ? (
        <Card className="mt-5">
          <CardContent className="flex flex-col items-start gap-2 p-6">
            <p className="text-card font-medium">Nessuna casella collegata</p>
            <p className="max-w-[52ch] text-meta text-ink-2">
              Per inviare il preventivo dalla tua casella (e farlo comparire in «Inviata»), collega
              Gmail o Outlook. Ci vogliono dieci secondi.
            </p>
            <Link
              href="/settings/mail"
              className="mt-1 inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
            >
              Vai alle caselle
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Composer
          quoteId={id}
          casella={casella.email}
          numero={preventivo.numero}
          cliente={preventivo.cliente.nome}
          emailCliente={preventivo.cliente.email ?? null}
          totale={preventivo.totali.totale}
          bozzaIniziale={
            bozza
              ? { id: bozza.id, oggetto: bozza.subject ?? '', testo: bozza.body ?? '', a: bozza.to_emails }
              : null
          }
        />
      )}
    </main>
  )
}

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { headers } from 'next/headers'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Campo, Input } from '@/components/ui/input'
import { clientAdmin } from '@/lib/db/admin'

export const metadata: Metadata = { title: 'Invia una richiesta · Fasterday' }

/** Limite semplice in memoria: sufficiente per una v1 a singola istanza. */
const contatore = new Map<string, { quanti: number; fino: number }>()

function consentito(chiave: string): boolean {
  const adesso = Date.now()
  const voce = contatore.get(chiave)
  if (!voce || voce.fino < adesso) {
    contatore.set(chiave, { quanti: 1, fino: adesso + 10 * 60 * 1000 })
    return true
  }
  if (voce.quanti >= 5) return false
  voce.quanti += 1
  return true
}

async function invia(formData: FormData) {
  'use server'

  const slug = String(formData.get('slug') ?? '')
  const nome = String(formData.get('nome') ?? '').trim()
  const email = String(formData.get('email') ?? '').trim()
  const testo = String(formData.get('testo') ?? '').trim()

  if (!slug || testo.length < 10) return

  const intestazioni = await headers()
  const indirizzo = intestazioni.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'sconosciuto'
  if (!consentito(indirizzo)) return

  const admin = clientAdmin()
  const { data: organizzazione } = await admin
    .from('organizations')
    .select('id, name')
    .eq('slug', slug)
    .maybeSingle()

  if (!organizzazione) return

  const dominio = email.includes('@') ? email.split('@')[1]?.toLowerCase() : null
  let clienteId: string | null = null

  if (dominio) {
    const { data: cliente } = await admin
      .from('customers')
      .select('id')
      .eq('organization_id', organizzazione.id)
      .eq('domain', dominio)
      .maybeSingle()
    clienteId = cliente?.id ?? null
  }

  if (!clienteId && nome) {
    const { data: nuovo } = await admin
      .from('customers')
      .insert({
        organization_id: organizzazione.id,
        name: nome,
        email: email || null,
        domain: dominio,
      })
      .select('id')
      .single()
    clienteId = nuovo?.id ?? null
  }

  const { data: richiesta } = await admin
    .from('requests')
    .insert({
      organization_id: organizzazione.id,
      source: 'form',
      status: 'new',
      customer_id: clienteId,
      raw: { oggetto: `Richiesta dal modulo di ${nome || email || 'un cliente'}`, testo, email, nome },
    })
    .select('id')
    .single()

  if (richiesta) {
    await admin.from('opportunities').insert({
      organization_id: organizzazione.id,
      request_id: richiesta.id,
      customer_id: clienteId,
      stage: 'new',
      value_cents: 0,
    })
  }
}

export default async function ModuloPubblico({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  // Lettura pubblica: serve solo nome e logo, quindi si usa il client privilegiato
  // (la RLS bloccherebbe un anonimo sulla tabella organizations).
  const supabase = clientAdmin()

  const { data: organizzazione } = await supabase
    .from('organizations')
    .select('name, logo_url, slug')
    .eq('slug', slug)
    .maybeSingle()

  if (!organizzazione) notFound()

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[620px] flex-col justify-center px-4 py-10">
      <Card>
        <CardContent className="flex flex-col gap-5 p-6">
          <div className="flex flex-col gap-1">
            {organizzazione.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={organizzazione.logo_url}
                alt={organizzazione.name}
                className="mb-2 h-8 w-auto self-start object-contain"
              />
            ) : null}
            <h1 className="text-page font-medium">Chiedi un preventivo</h1>
            <p className="text-meta text-ink-2">
              Scrivi cosa ti serve, con le misure se le hai. Ti risponderemo con un preventivo.
            </p>
          </div>

          <form action={invia} className="flex flex-col gap-4">
            <input type="hidden" name="slug" value={organizzazione.slug} />

            <Campo etichetta="Il tuo nome o la tua azienda" htmlFor="nome">
              <Input id="nome" name="nome" placeholder="Rossi Costruzioni" required />
            </Campo>

            <Campo etichetta="Email" htmlFor="email" suggerimento="Serve per risponderti">
              <Input id="email" name="email" type="email" placeholder="tu@azienda.it" required />
            </Campo>

            <Campo etichetta="Cosa ti serve" htmlFor="testo">
              <textarea
                id="testo"
                name="testo"
                rows={6}
                required
                minLength={10}
                placeholder="Per esempio: mi servono 12 m² di finestre PVC bianche per una villetta a Vercelli, consegna entro marzo."
                className="w-full rounded-input bg-ink/[0.04] px-3 py-2 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              />
            </Campo>

            <Button type="submit">Invia la richiesta</Button>
          </form>

          <p className="text-meta text-ink-3">
            I tuoi dati vengono usati solo per preparare il preventivo da {organizzazione.name}.
          </p>
        </CardContent>
      </Card>
    </main>
  )
}

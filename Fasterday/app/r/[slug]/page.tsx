import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { headers } from 'next/headers'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Campo, Input } from '@/components/ui/input'
import { clientServer } from '@/lib/db/server'

export const metadata: Metadata = { title: 'Invia una richiesta · Fasterday' }

/** Nome e logo cambiano di rado: la pagina si rigenera ogni minuto. */
export const revalidate = 60

type InfoOrganizzazione = { nome: string; logo_url: string | null; slug: string }

/** Chiamata RPC tipizzata: le funzioni pubbliche non stanno nei tipi generati. */
function rpc(supabase: Awaited<ReturnType<typeof clientServer>>) {
  return supabase.rpc.bind(supabase) as unknown as (
    nome: string,
    argomenti: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>
}

/** Limite semplice in memoria: sufficiente per una v1 a istanza singola. */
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

export default async function ModuloPubblico({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const supabase = await clientServer()

  const risposta = await rpc(supabase)('info_organizzazione', { slug_testo: slug })
  const organizzazione = ((risposta.data ?? []) as InfoOrganizzazione[])[0]

  if (!organizzazione) notFound()

  async function invia(formData: FormData) {
    'use server'

    const slugModulo = String(formData.get('slug') ?? '')
    const nome = String(formData.get('nome') ?? '').trim()
    const email = String(formData.get('email') ?? '').trim()
    const testo = String(formData.get('testo') ?? '').trim()

    if (!slugModulo || testo.length < 10) return

    const intestazioni = await headers()
    const indirizzo = intestazioni.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'sconosciuto'
    if (!consentito(indirizzo)) return

    const client = await clientServer()
    await rpc(client)('invia_richiesta_pubblica', {
      slug_testo: slugModulo,
      nome_cliente: nome,
      email_cliente: email,
      testo_richiesta: testo,
    })
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[620px] flex-col justify-center px-4 py-10">
      <Card>
        <CardContent className="flex flex-col gap-5 p-6">
          <div className="flex flex-col gap-1">
            {organizzazione.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={organizzazione.logo_url}
                alt={organizzazione.nome}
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
            I tuoi dati vengono usati solo per preparare il preventivo da {organizzazione.nome}.
          </p>
        </CardContent>
      </Card>
    </main>
  )
}

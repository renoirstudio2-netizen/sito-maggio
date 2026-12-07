import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { Procedura, type DatiIniziali } from '@/components/onboarding/procedura'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export const metadata: Metadata = { title: 'Configurazione · Fasterday' }

const REGOLE_VUOTE: DatiIniziali['regole'] = {
  margineMinimo: '15',
  scontoVolume: '7',
  sogliaVolume: '10',
  spedizione: '90',
  spedizioneGratisOltre: '5000',
  validitaGiorni: '30',
  pagamento: '',
  resa: '',
  noteLegali: '',
}

function inEuro(centesimi: number | null | undefined): string {
  if (!centesimi) return ''
  return (centesimi / 100).toFixed(2).replace('.', ',')
}

function inPercentuale(puntiBase: number | null | undefined): string {
  if (puntiBase === null || puntiBase === undefined) return ''
  return String(Math.round(puntiBase / 100))
}

export default async function PaginaOnboarding() {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')

  const dominio = process.env.INBOUND_EMAIL_DOMAIN ?? 'inbox.fasterday.it'

  if (sessione.stato === 'senza_organizzazione') {
    const iniziale: DatiIniziali = {
      passo: 1,
      nomeUtente: sessione.utente.nome ?? '',
      azienda: {
        ragioneSociale: '',
        emailRisposta: sessione.utente.email ?? '',
        colorePreventivi: '#141413',
        logoUrl: null,
      },
      regole: REGOLE_VUOTE,
      dominioInoltro: `inoltro@${dominio}`,
    }
    return <Procedura iniziale={iniziale} />
  }

  const { organizzazione } = sessione
  const supabase = await clientServer()

  const [{ count: prodotti }, regoleGrezze, termini] = await Promise.all([
    supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizzazione.id),
    supabase
      .from('pricing_rules')
      .select('type, params')
      .eq('organization_id', organizzazione.id)
      .eq('active', true),
    supabase
      .from('commercial_terms')
      .select('payment_terms, validity_days, delivery_terms, notes_legal')
      .eq('organization_id', organizzazione.id)
      .maybeSingle(),
  ])

  const haProdotti = (prodotti ?? 0) > 0
  const regole = regoleGrezze.data ?? []
  const margine = regole.find((regola) => regola.type === 'margin_floor')
  const volume = regole.find((regola) => regola.type === 'volume_tier')
  const spedizione = regole.find((regola) => regola.type === 'shipping')

  const parametriMargine = (margine?.params ?? {}) as { min_bps?: number }
  const parametriVolume = (volume?.params ?? {}) as {
    tiers?: Array<{ min_qty?: number; discount_bps?: number }>
  }
  const parametriSpedizione = (spedizione?.params ?? {}) as {
    base_cents?: number
    free_over_cents?: number
  }
  const primoScaglione = parametriVolume.tiers?.[0]

  const passo = !haProdotti ? 2 : regole.length === 0 ? 3 : 4

  const iniziale: DatiIniziali = {
    passo,
    nomeUtente: sessione.utente.nome ?? '',
    azienda: {
      ragioneSociale: organizzazione.name,
      emailRisposta: organizzazione.reply_email ?? '',
      colorePreventivi: organizzazione.quote_color ?? '#141413',
      logoUrl: organizzazione.logo_url,
    },
    regole: {
      margineMinimo: inPercentuale(parametriMargine.min_bps) || REGOLE_VUOTE.margineMinimo,
      scontoVolume: inPercentuale(primoScaglione?.discount_bps) || REGOLE_VUOTE.scontoVolume,
      sogliaVolume: String(primoScaglione?.min_qty ?? REGOLE_VUOTE.sogliaVolume),
      spedizione: inEuro(parametriSpedizione.base_cents) || REGOLE_VUOTE.spedizione,
      spedizioneGratisOltre:
        inEuro(parametriSpedizione.free_over_cents) || REGOLE_VUOTE.spedizioneGratisOltre,
      validitaGiorni: String(termini.data?.validity_days ?? 30),
      pagamento: termini.data?.payment_terms ?? '',
      resa: termini.data?.delivery_terms ?? '',
      noteLegali: termini.data?.notes_legal ?? '',
    },
    dominioInoltro: `${organizzazione.slug}@${dominio}`,
  }

  return <Procedura iniziale={iniziale} />
}

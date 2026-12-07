'use server'

import { revalidatePath, revalidateTag } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import {
  analizzaConMappatura,
  analizzaListino as analizzaFile,
  type AnalisiListino,
  type Mappatura,
  type RigaListino,
} from '@/lib/onboarding/listino'

export type Risultato = { ok: boolean; errore?: string }

type Contesto =
  | { ok: true; organizzazioneId: string; supabase: Awaited<ReturnType<typeof clientServer>> }
  | { ok: false; errore: string }

async function contesto(): Promise<Contesto> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return { ok: false, errore: 'Sessione non valida: accedi di nuovo.' }
  }
  const supabase = await clientServer()
  return { ok: true, organizzazioneId: sessione.organizzazione.id, supabase }
}

function slugDa(nome: string) {
  const base = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return base || 'azienda'
}

/** Nome della persona: serve al saluto in home. Sta nei metadati dell'utente. */
export async function salvaNome(nome: string): Promise<Risultato> {
  const pulito = nome.trim().replace(/\s+/g, ' ').slice(0, 80)
  if (pulito.length < 2) return { ok: false, errore: 'Scrivi come ti chiami.' }

  const supabase = await clientServer()
  const { error } = await supabase.auth.updateUser({ data: { nome: pulito } })
  if (error) return { ok: false, errore: error.message }

  revalidateTag('sessione-membro', 'max')
  revalidatePath('/onboarding')
  return { ok: true }
}

/** Passo 1: crea l'organizzazione, l'appartenenza owner e le impostazioni. */
export async function creaAzienda(dati: {
  ragioneSociale: string
  emailRisposta: string
  colorePreventivi: string
}): Promise<Risultato & { organizzazioneId?: string }> {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') return { ok: false, errore: 'Accedi per creare l\'azienda.' }
  if (sessione.stato === 'ok') return { ok: true, organizzazioneId: sessione.organizzazione.id }

  const ragioneSociale = dati.ragioneSociale.trim()
  if (ragioneSociale.length < 2) return { ok: false, errore: 'Inserisci la ragione sociale.' }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dati.emailRisposta)) {
    return { ok: false, errore: "L'email di risposta non è valida." }
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(dati.colorePreventivi)) {
    return { ok: false, errore: 'Il colore deve essere esadecimale, per esempio #141413.' }
  }

  const supabase = await clientServer()
  const slug = `${slugDa(ragioneSociale)}-${Math.random().toString(36).slice(2, 6)}`

  const { data: organizzazione, error: erroreOrg } = await supabase
    .from('organizations')
    .insert({
      name: ragioneSociale,
      slug,
      reply_email: dati.emailRisposta.trim(),
      quote_color: dati.colorePreventivi,
    })
    .select('id')
    .single()

  if (erroreOrg || !organizzazione) {
    return { ok: false, errore: `Non riesco a creare l'azienda: ${erroreOrg?.message ?? 'errore'}` }
  }

  const { error: erroreMembro } = await supabase.from('memberships').insert({
    organization_id: organizzazione.id,
    user_id: sessione.utente.id,
    role: 'owner',
  })

  if (erroreMembro) {
    return { ok: false, errore: `Azienda creata ma senza accesso: ${erroreMembro.message}` }
  }

  await supabase.from('settings').insert({ organization_id: organizzazione.id })

  revalidatePath('/onboarding')
  return { ok: true, organizzazioneId: organizzazione.id }
}

/** Logo dell'azienda su Storage, cartella dell'organizzazione. */
export async function caricaLogo(formData: FormData): Promise<{ ok: boolean; url?: string; errore?: string }> {
  const base = await contesto()
  if (!base.ok) return base

  const file = formData.get('logo')
  if (!(file instanceof File) || file.size === 0) return { ok: false, errore: 'Nessun file ricevuto.' }
  if (file.size > 2 * 1024 * 1024) return { ok: false, errore: 'Il logo supera i 2 MB.' }

  const estensione = (file.name.split('.').pop() ?? 'png').toLowerCase()
  const percorso = `${base.organizzazioneId}/logo-${Date.now()}.${estensione}`

  const { error: erroreCaricamento } = await base.supabase.storage
    .from('logos')
    .upload(percorso, file, { upsert: true, contentType: file.type || 'image/png' })

  if (erroreCaricamento) {
    return { ok: false, errore: `Caricamento non riuscito: ${erroreCaricamento.message}` }
  }

  const { data } = base.supabase.storage.from('logos').getPublicUrl(percorso)

  const { error: erroreAggiornamento } = await base.supabase
    .from('organizations')
    .update({ logo_url: data.publicUrl })
    .eq('id', base.organizzazioneId)

  if (erroreAggiornamento) {
    return { ok: false, errore: `Logo caricato ma non salvato: ${erroreAggiornamento.message}` }
  }

  revalidatePath('/onboarding')
  return { ok: true, url: data.publicUrl }
}

/** Passo 2a: legge il file e propone la mappatura delle colonne (nessuna scrittura). */
export async function analizzaListino(formData: FormData): Promise<{
  ok: boolean
  errore?: string
  analisi?: AnalisiListino
}> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const file = formData.get('listino')
  if (!(file instanceof File) || file.size === 0) return { ok: false, errore: 'Nessun file ricevuto.' }
  if (file.size > 8 * 1024 * 1024) return { ok: false, errore: 'Il file supera gli 8 MB.' }

  const mappaturaGrezza = formData.get('mappatura')

  try {
    const buffer = await file.arrayBuffer()

    if (mappaturaGrezza) {
      const mappatura = JSON.parse(String(mappaturaGrezza)) as Mappatura
      return { ok: true, analisi: analizzaConMappatura(buffer, mappatura) }
    }

    return { ok: true, analisi: analizzaFile(buffer) }
  } catch (errore) {
    const messaggio = errore instanceof Error ? errore.message : 'errore'
    return { ok: false, errore: `File non leggibile: ${messaggio}` }
  }
}

/** Passo 2b: importa prodotti e prezzi confermati. */
export async function confermaListino(dati: {
  righe: RigaListino[]
}): Promise<Risultato & { importati?: number }> {
  const base = await contesto()
  if (!base.ok) return base
  if (!dati.righe.length) return { ok: false, errore: 'Nessuna riga da importare.' }

  const prodotti = dati.righe.map((riga) => ({
    organization_id: base.organizzazioneId,
    sku: riga.sku,
    name: riga.nome,
    description: riga.descrizione,
    uom: riga.unita || 'pz',
    attributes: riga.costoCentesimi ? { cost_cents: riga.costoCentesimi } : {},
  }))

  const { data: salvati, error: erroreProdotti } = await base.supabase
    .from('products')
    .upsert(prodotti, { onConflict: 'organization_id,sku' })
    .select('id, sku')

  if (erroreProdotti || !salvati) {
    return { ok: false, errore: `Import non riuscito: ${erroreProdotti?.message ?? 'errore'}` }
  }

  const perSku = new Map(salvati.map((prodotto) => [prodotto.sku, prodotto.id]))
  const prezzi = dati.righe.flatMap((riga) => {
    const productId = perSku.get(riga.sku)
    if (!productId) return []
    return [
      {
        organization_id: base.organizzazioneId,
        product_id: productId,
        unit_price_cents: riga.prezzoCentesimi,
        min_qty: riga.quantitaMinima || 1,
      },
    ]
  })

  if (prezzi.length) {
    const { error: errorePrezzi } = await base.supabase.from('price_entries').insert(prezzi)
    if (errorePrezzi) {
      return { ok: false, errore: `Prodotti salvati, prezzi no: ${errorePrezzi.message}` }
    }
  }

  revalidatePath('/onboarding')
  return { ok: true, importati: prezzi.length }
}

/** Passo 3: regole di prezzo e condizioni commerciali. */
export async function salvaRegole(dati: {
  margineMinimoBps: number
  scontoVolumeBps: number
  sogliaVolume: number
  spedizioneCents: number
  spedizioneGratisOltreCents: number
  validitaGiorni: number
  pagamento: string
  resa: string
  noteLegali: string
}): Promise<Risultato> {
  const base = await contesto()
  if (!base.ok) return base

  const regole = [
    {
      organization_id: base.organizzazioneId,
      type: 'margin_floor' as const,
      params: { min_bps: Math.max(0, Math.round(dati.margineMinimoBps)) },
      priority: 10,
    },
    {
      organization_id: base.organizzazioneId,
      type: 'volume_tier' as const,
      params: {
        tiers: [
          {
            min_qty: Math.max(2, Math.round(dati.sogliaVolume)),
            discount_bps: Math.max(0, Math.round(dati.scontoVolumeBps)),
          },
        ],
      },
      priority: 20,
    },
    {
      organization_id: base.organizzazioneId,
      type: 'shipping' as const,
      params: {
        base_cents: Math.max(0, Math.round(dati.spedizioneCents)),
        free_over_cents: Math.max(0, Math.round(dati.spedizioneGratisOltreCents)),
      },
      priority: 40,
    },
  ]

  const { error: errorePulizia } = await base.supabase
    .from('pricing_rules')
    .delete()
    .eq('organization_id', base.organizzazioneId)
    .in('type', ['margin_floor', 'volume_tier', 'shipping'])

  if (errorePulizia) return { ok: false, errore: errorePulizia.message }

  const { error: erroreRegole } = await base.supabase.from('pricing_rules').insert(regole)
  if (erroreRegole) return { ok: false, errore: erroreRegole.message }

  const { error: erroreRimozioneCondizioni } = await base.supabase
    .from('commercial_terms')
    .delete()
    .eq('organization_id', base.organizzazioneId)

  if (erroreRimozioneCondizioni) return { ok: false, errore: erroreRimozioneCondizioni.message }

  const { error: erroreCondizioni } = await base.supabase.from('commercial_terms').insert({
    organization_id: base.organizzazioneId,
    payment_terms: dati.pagamento || null,
    validity_days: Math.max(1, Math.round(dati.validitaGiorni)),
    delivery_terms: dati.resa || null,
    notes_legal: dati.noteLegali || null,
  })

  if (erroreCondizioni) return { ok: false, errore: erroreCondizioni.message }

  revalidatePath('/onboarding')
  return { ok: true }
}

/** Passo 4: una richiesta di prova per verificare che l'inoltro funzioni. */
export async function creaRichiestaProva(): Promise<Risultato> {
  const base = await contesto()
  if (!base.ok) return base

  const { data: richiesta, error: erroreRichiesta } = await base.supabase
    .from('requests')
    .insert({
      organization_id: base.organizzazioneId,
      source: 'form',
      status: 'new',
      raw: {
        prova: true,
        oggetto: 'Richiesta di prova',
        testo: 'Questa è una richiesta di prova creata durante la configurazione.',
      },
    })
    .select('id')
    .single()

  if (erroreRichiesta || !richiesta) {
    return { ok: false, errore: erroreRichiesta?.message ?? 'Richiesta non creata' }
  }

  const { error: erroreOpportunita } = await base.supabase.from('opportunities').insert({
    organization_id: base.organizzazioneId,
    request_id: richiesta.id,
    stage: 'new',
    value_cents: 0,
  })

  if (erroreOpportunita) return { ok: false, errore: erroreOpportunita.message }

  revalidatePath('/onboarding')
  return { ok: true }
}

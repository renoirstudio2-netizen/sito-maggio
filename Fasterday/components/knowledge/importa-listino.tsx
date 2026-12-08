'use client'

import * as React from 'react'
import { Upload } from 'lucide-react'

const CAMPI = ['sku', 'nome', 'prezzo', 'quantita', 'costo', 'ignora'] as const

type Proposta = {
  fonte: string
  intestazioni: string[]
  mappatura: Record<string, string>
  confidenza: number
  anteprima: string[][]
  totaleRighe: number
}

type Esito = {
  ok: boolean
  nuovi: number
  aggiornati: number
  invariati: number
  scartati: number
  errore?: string
}

/**
 * P21 · Mappatore: carichi il file, Fasterday propone le colonne, tu confermi.
 * Prima di applicare vedi quante righe sono nuove, quante cambiano e quante no.
 */
export function ImportaListino() {
  const [proposta, setProposta] = React.useState<Proposta | null>(null)
  const [mappatura, setMappatura] = React.useState<Record<string, string>>({})
  const [file, setFile] = React.useState<File | null>(null)
  const [esito, setEsito] = React.useState<Esito | null>(null)
  const [errore, setErrore] = React.useState<string | null>(null)
  const [inCorso, setInCorso] = React.useState(false)

  async function carica(scelto: File | null) {
    if (!scelto) return
    setFile(scelto)
    setErrore(null)
    setEsito(null)
    setInCorso(true)

    const modulo = new FormData()
    modulo.append('file', scelto)

    try {
      const risposta = await fetch('/api/knowledge/import', { method: 'POST', body: modulo })
      const dati = (await risposta.json()) as Proposta & { errore?: string }
      if (!risposta.ok) {
        setErrore(dati.errore ?? 'File non letto.')
        return
      }
      setProposta(dati)
      setMappatura(dati.mappatura)
    } finally {
      setInCorso(false)
    }
  }

  async function applica() {
    if (!file) return
    setInCorso(true)
    setErrore(null)

    const modulo = new FormData()
    modulo.append('file', file)
    modulo.append('mappatura', JSON.stringify(mappatura))

    try {
      const risposta = await fetch('/api/knowledge/import/applica', { method: 'POST', body: modulo })
      const dati = (await risposta.json()) as Esito
      if (!risposta.ok || !dati.ok) {
        setErrore(dati.errore ?? 'Import non riuscito.')
        return
      }
      setEsito(dati)
      setProposta(null)
      setFile(null)
    } finally {
      setInCorso(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-card border border-dashed border-line bg-surface p-6 text-center">
        <Upload size={20} strokeWidth={1.5} className="text-ink-3" aria-hidden />
        <span className="text-base text-ink">Carica il listino</span>
        <span className="text-meta text-ink-3">Excel o CSV, anche con più scaglioni</span>
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={(evento) => void carica(evento.target.files?.[0] ?? null)}
          className="hidden"
        />
      </label>

      {inCorso ? <p className="text-meta text-ink-3">Sto leggendo il file…</p> : null}
      {errore ? <p className="text-meta text-[#CE0B00]">{errore}</p> : null}

      {esito ? (
        <div className="rounded-card border border-line bg-surface p-4 text-base text-ink">
          <p className="font-medium">Listino applicato</p>
          <p className="mt-1 text-meta text-ink-2">
            {esito.nuovi} nuovi · {esito.aggiornati} aggiornati · {esito.invariati} invariati ·{' '}
            {esito.scartati} scartati
          </p>
        </div>
      ) : null}

      {proposta ? (
        <div className="flex flex-col gap-3">
          <p className="text-meta text-ink-2">
            {proposta.fonte} · {proposta.totaleRighe} righe · confidenza{' '}
            {Math.round(proposta.confidenza * 100)}%
          </p>

          <div className="flex flex-wrap gap-2">
            {proposta.intestazioni.map((intestazione) => (
              <label key={intestazione} className="flex items-center gap-1 text-meta text-ink-2">
                <span className="max-w-[160px] truncate">{intestazione}</span>
                <select
                  value={mappatura[intestazione] ?? 'ignora'}
                  onChange={(evento) =>
                    setMappatura((prima) => ({ ...prima, [intestazione]: evento.target.value }))
                  }
                  className="h-8 rounded-input bg-ink/[0.04] px-2 text-meta text-ink focus-visible:outline-none"
                >
                  {CAMPI.map((campo) => (
                    <option key={campo} value={campo}>
                      {campo}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <div className="overflow-x-auto rounded-card border border-line">
            <table className="w-full text-meta">
              <thead className="bg-ink/[0.03]">
                <tr>
                  {proposta.intestazioni.map((intestazione) => (
                    <th key={intestazione} className="px-2 py-1 text-left font-medium">
                      {intestazione}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {proposta.anteprima.map((riga, indice) => (
                  <tr key={indice} className="border-t border-line/60">
                    {proposta.intestazioni.map((_, colonna) => (
                      <td key={colonna} className="px-2 py-1">
                        {riga[colonna] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={() => void applica()}
            disabled={inCorso}
            className="inline-flex h-9 w-fit items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface disabled:opacity-40"
          >
            Applica al listino
          </button>
        </div>
      ) : null}
    </div>
  )
}

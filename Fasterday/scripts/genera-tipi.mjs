#!/usr/bin/env node
/**
 * Genera lib/db/types.ts dalla migrazione SQL.
 *
 * Uso: npm run tipi
 *
 * Perché uno script e non `supabase gen types`: qui non c'è un accesso diretto
 * al database in locale, e la migrazione è la fonte di verità dello schema.
 * Il parser è volutamente semplice: le colonne sono una per riga, come nello
 * stile della migrazione. Se lo stile cambia, lo script va aggiornato insieme.
 *
 * Quando il progetto avrà `supabase` CLI e un accesso diretto, si può sostituire
 * con `supabase gen types typescript --project-id <ref> > lib/db/types.ts`.
 */
import fs from 'node:fs'
import path from 'node:path'

const RADICE = process.cwd()
const CARTELLA = path.join(RADICE, 'supabase', 'migrations')
const USCITA = path.join(RADICE, 'lib', 'db', 'types.ts')

const sql = fs
  .readdirSync(CARTELLA)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => fs.readFileSync(path.join(CARTELLA, f), 'utf8'))
  .join('\n')

/** Valori delle enum, letti dalla migrazione. */
const enumDaSql = new Map()
for (const trovato of sql.matchAll(/create type (\w+) as enum \(([^)]+)\);/g)) {
  const valori = trovato[2].split(',').map((v) => v.trim().replace(/^'|'$/g, ''))
  enumDaSql.set(trovato[1], valori)
}

function dividiColonne(corpo) {
  const pezzi = []
  let profondita = 0
  let dentroStringa = false
  let corrente = ''

  for (let i = 0; i < corpo.length; i += 1) {
    const carattere = corpo[i]

    if (carattere === "'") {
      // '' è una virgoletta escapata, non la chiusura della stringa.
      if (dentroStringa && corpo[i + 1] === "'") {
        corrente += "''"
        i += 1
        continue
      }
      dentroStringa = !dentroStringa
      corrente += carattere
      continue
    }

    if (!dentroStringa) {
      if (carattere === '(') profondita += 1
      if (carattere === ')') profondita -= 1
      if (carattere === ',' && profondita === 0) {
        pezzi.push(corrente)
        corrente = ''
        continue
      }
    }

    corrente += carattere
  }

  if (corrente.trim()) pezzi.push(corrente)
  return pezzi
}

function tipoTs(tipoBase, nomeColonna) {
  const tipo = tipoBase.toLowerCase()

  if (enumDaSql.has(tipo)) return enumDaSql.get(tipo).map((v) => `'${v}'`).join(' | ')
  if (tipo === 'uuid' || tipo === 'text') return 'string'
  if (tipo === 'timestamptz' || tipo === 'date' || tipo === 'time') return 'string'
  if (tipo === 'boolean') return 'boolean'
  // Gli array si riconoscono prima dei tipi base: `integer[]` deve dare number[].
  if (tipo.endsWith('[]')) return `${tipoTs(tipo.slice(0, -2), nomeColonna)}[]`
  if (tipo.startsWith('numeric') || tipo.startsWith('integer') || tipo.startsWith('bigint')) {
    return 'number'
  }
  if (tipo === 'jsonb' || tipo === 'json') return 'Json'
  if (tipo.startsWith('int4range')) return 'string'
  throw new Error(`Tipo non mappato: ${tipoBase} (colonna ${nomeColonna})`)
}

const tabelle = []
for (const trovato of sql.matchAll(/create table (?:if not exists )?(\w+) \(\n([\s\S]*?)\n\);/g)) {
  const nome = trovato[1]
  const colonne = []

  for (const pezzo of dividiColonne(trovato[2])) {
    const riga = pezzo.trim().replace(/\s+/g, ' ')
    if (!riga) continue
    if (/^(unique|check|primary key|foreign key|constraint)\b/i.test(riga)) continue

    const abbinato = riga.match(/^(\w+) (.+)$/)
    if (!abbinato) throw new Error(`Riga non capita in ${nome}: ${riga}`)

    const [, colonna, resto] = abbinato
    const tipoGrezzo = resto.match(/^(\w+(?:\([\d,\s]+\))?(?:\[\])?)/)[1]
    const nonNullo = /not null/i.test(resto) || /primary key/i.test(resto)
    colonne.push({
      nome: colonna,
      tipo: tipoTs(tipoGrezzo, `${nome}.${colonna}`),
      obbligatoria: nonNullo && !/default /i.test(resto),
      nullable: !nonNullo,
    })
  }

  tabelle.push({ nome, colonne })
}

/* Colonne aggiunte con alter table nelle migrazioni successive. */
for (const trovato of sql.matchAll(/alter table (\w+)\s+add column (?:if not exists )?(\w+) ([^;]+);/g)) {
  const [, nomeTabella, nomeColonna, resto] = trovato
  const tabella = tabelle.find((voce) => voce.nome === nomeTabella)
  if (!tabella) continue
  if (tabella.colonne.some((colonna) => colonna.nome === nomeColonna)) continue

  const tipoGrezzo = resto.trim().match(/^(\w+(?:\([\d,\s]+\))?(?:\[\])?)/)[1]
  const nonNullo = /not null/i.test(resto)

  tabella.colonne.push({
    nome: nomeColonna,
    tipo: tipoTs(tipoGrezzo, `${nomeTabella}.${nomeColonna}`),
    obbligatoria: nonNullo && !/default /i.test(resto),
    nullable: !nonNullo,
  })
}

/* Funzioni SQL chiamabili dal client (RPC): argomenti e tipo di ritorno. */
const funzioni = []
for (const trovato of sql.matchAll(
  /create or replace function public\.(\w+)\(([^)]*)\)\s*returns (\w+)/g,
)) {
  const [, nome, argomenti, ritorno] = trovato
  const args = argomenti
    .split(',')
    .map((voce) => voce.trim())
    .filter(Boolean)
    .map((voce) => {
      const [nomeArg, tipoArg] = voce.split(/\s+/)
      return `${nomeArg}: ${tipoTs(tipoArg, `${nome}.${nomeArg}`)}`
    })

  funzioni.push({
    nome,
    args,
    ritorno:
      ritorno === 'jsonb' || ritorno === 'json'
        ? 'Json'
        : ritorno === 'trigger' || ritorno === 'void'
          ? 'null'
          : tipoTs(ritorno, `${nome} (ritorno)`),
  })
}

const bloccoFunzioni = funzioni
  .map(
    (f) =>
      `      ${f.nome}: { Args: { ${f.args.join('; ')} }; Returns: ${f.ritorno} }`,
  )
  .join('\n')

function bloccoRiga(colonne, modo) {
  const righe = colonne.map((colonna) => {
    const chiave = `${colonna.nome}`
    if (modo === 'Update') return `        ${chiave}?: ${colonna.tipo} | null`
    const opzionale = modo === 'Insert' && !colonna.obbligatoria
    const tipo = colonna.nullable && modo !== 'Update' ? `${colonna.tipo} | null` : colonna.tipo
    return `        ${chiave}${opzionale ? '?' : ''}: ${tipo}`
  })
  return righe.join('\n')
}

const blocchiTabelle = tabelle
  .map(
    (t) => `      ${t.nome}: {
        Row: {
${bloccoRiga(t.colonne, 'Row')}
        }
        Insert: {
${bloccoRiga(t.colonne, 'Insert')}
        }
        Update: {
${bloccoRiga(t.colonne, 'Update')}
        }
        Relationships: []
      }`,
  )
  .join('\n')

const blocchiEnum = [...enumDaSql.entries()]
  .map(([nome, valori]) => `      ${nome}: ${valori.map((v) => `'${v}'`).join(' | ')}`)
  .join('\n')

const contenuto = `/* File generato da scripts/genera-tipi.mjs — non modificare a mano. */
/* Esegui \`npm run tipi\` dopo ogni modifica a supabase/migrations. */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
${blocchiTabelle}
    }
    Views: Record<string, never>
    Functions: {
${bloccoFunzioni}
    }
    Enums: {
${blocchiEnum}
    }
    CompositeTypes: Record<string, never>
  }
}

export type Tabelle = keyof Database['public']['Tables']
export type Riga<T extends Tabelle> = Database['public']['Tables'][T]['Row']
export type Inserimento<T extends Tabelle> = Database['public']['Tables'][T]['Insert']
export type Aggiornamento<T extends Tabelle> = Database['public']['Tables'][T]['Update']
`

fs.writeFileSync(USCITA, contenuto)
console.log(
  `✓ ${path.relative(RADICE, USCITA)} — ${tabelle.length} tabelle, ${enumDaSql.size} enum`,
)

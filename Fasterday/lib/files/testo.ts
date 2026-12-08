/**
 * P19 · Lettura dei file caricati.
 *
 * Ritorna solo testo: chi decide cosa farne è la pipeline di estrazione, come
 * per le email. I parser pesanti si importano qui dentro, così non finiscono
 * nel bundle delle pagine.
 */
export type EsitoFile = { ok: true; testo: string; formato: string } | { ok: false; errore: string }

const MASSIMO_CARATTERI = 60_000

export async function testoDaFile(nome: string, dati: ArrayBuffer): Promise<EsitoFile> {
  const estensione = nome.toLowerCase().split('.').pop() ?? ''
  const buffer = Buffer.from(dati)

  try {
    if (['txt', 'md', 'csv', 'eml', 'html', 'htm'].includes(estensione)) {
      return { ok: true, testo: buffer.toString('utf8').slice(0, MASSIMO_CARATTERI), formato: estensione }
    }

    if (estensione === 'pdf') {
      const { extractText, getDocumentProxy } = await import('unpdf')
      const pdf = await getDocumentProxy(new Uint8Array(dati))
      const { text } = await extractText(pdf, { mergePages: true })
      return { ok: true, testo: String(text).slice(0, MASSIMO_CARATTERI), formato: 'pdf' }
    }

    if (estensione === 'docx') {
      const mammoth = await import('mammoth')
      const { value } = await mammoth.extractRawText({ buffer })
      return { ok: true, testo: value.slice(0, MASSIMO_CARATTERI), formato: 'docx' }
    }

    if (['xlsx', 'xls'].includes(estensione)) {
      const XLSX = await import('xlsx')
      const libro = XLSX.read(buffer, { type: 'buffer' })
      const testo = libro.SheetNames.map((foglio) =>
        XLSX.utils.sheet_to_csv(libro.Sheets[foglio] ?? {}),
      ).join('\n\n')
      return { ok: true, testo: testo.slice(0, MASSIMO_CARATTERI), formato: 'xlsx' }
    }

    if (estensione === 'msg') {
      return {
        ok: false,
        errore: 'Il formato .msg di Outlook non è ancora supportato: esporta in .eml o incolla il testo.',
      }
    }

    if (['png', 'jpg', 'jpeg', 'webp', 'heic'].includes(estensione)) {
      return {
        ok: false,
        errore: 'Le immagini richiedono la lettura OCR, non ancora attiva: incolla il testo per ora.',
      }
    }

    return { ok: false, errore: `Formato .${estensione} non supportato.` }
  } catch (errore) {
    return {
      ok: false,
      errore: `Non riesco a leggere ${nome}: ${errore instanceof Error ? errore.message : 'errore'}`,
    }
  }
}

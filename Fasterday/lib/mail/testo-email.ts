/**
 * Estrae il testo leggibile da un messaggio grezzo MIME.
 * Serve al connettore IMAP: il classificatore ha bisogno del testo, non degli
 * header. Si tiene solo la prima parte utile e si taglia a 4000 caratteri.
 */
export function estraiTesto(grezzo: string, limite = 4000): string {
  if (!grezzo) return ''

  const separatore = grezzo.search(/\r?\n\r?\n/)
  if (separatore === -1) return grezzo.slice(0, limite).trim()

  let corpo = grezzo.slice(separatore).trim()

  // Multipart: si prendono le parti text/plain, altrimenti si ripulisce l'HTML.
  if (/content-type:\s*multipart/i.test(grezzo.slice(0, separatore))) {
    const confini = Array.from(grezzo.matchAll(/boundary="?([^";\r\n]+)"?/gi)).map((m) => m[1])
    const pezzi = confini.length
      ? corpo.split(new RegExp(`--${confini[0]}(?:--)?`, 'g'))
      : [corpo]

    const testo = pezzi.find((pezzo) => /content-type:\s*text\/plain/i.test(pezzo))
    if (testo) corpo = testo
    else {
      const html = pezzi.find((pezzo) => /content-type:\s*text\/html/i.test(pezzo))
      if (html) corpo = html
    }

    // Via gli header della parte.
    const fineHeader = corpo.search(/\r?\n\r?\n/)
    if (fineHeader !== -1) corpo = corpo.slice(fineHeader)
  }

  return ripulisci(corpo).slice(0, limite).trim()
}

function ripulisci(testo: string): string {
  return testo
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/=\r?\n/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
}

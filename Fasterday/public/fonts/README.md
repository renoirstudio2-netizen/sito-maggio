# Font Aeonik

Qui ci sono i due pesi usati dall'app, gli stessi file del sito:

- `Aeonik-Regular.woff2` (peso 400)
- `Aeonik-Medium.woff2` (peso 500)

Sono caricati da `lib/font-ui-aeonik.ts` con `next/font/local`; `app/layout.tsx`
importa quel modulo. `lib/font-ui.ts` (Inter) resta solo come ripiego tecnico se
i file dovessero sparire.

Non caricare altri pesi: il design system usa solo 400 e 500. Il peso 700 del
sito qui non serve, perché il grassetto è vietato.

Licenza: i file vengono dal sito esistente; la licenza Aeonik va comunque
verificata prima del lancio (vedi «Prima del lancio» nel piano di costruzione).

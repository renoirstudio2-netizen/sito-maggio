# Font Aeonik

Qui vanno i due file del font commerciale:

- `Aeonik-Regular.woff2` (peso 400)
- `Aeonik-Medium.woff2` (peso 500)

`lib/fonts.ts` li rileva a build time: se entrambi esistono usa Aeonik con
`next/font/local`, altrimenti ripiega su Inter. La licenza Aeonik è un requisito
prima del lancio (vedi «Prima del lancio» nel piano di costruzione).

Non caricare altri pesi: il design system usa solo 400 e 500.

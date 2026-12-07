import localFont from 'next/font/local'

/**
 * Versione Aeonik del font di interfaccia (font commerciale, richiede licenza).
 *
 * Non è ancora importata: si attiva quando i due file woff2 sono in
 * public/fonts. A quel punto basta sostituire, in app/layout.tsx e in
 * app/design/page.tsx, l'import di `fontUi` da '@/lib/font-ui' a
 * '@/lib/font-ui-aeonik'. Nessun altro cambio è necessario.
 *
 * Pesi ammessi dal design system: solo 400 e 500, mai bold.
 */
export const fontUi = localFont({
  src: [
    { path: '../public/fonts/Aeonik-Regular.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/Aeonik-Medium.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-ui',
  display: 'swap',
  fallback: ['Inter', 'system-ui', 'sans-serif'],
})

export const fontInUso = 'Aeonik'

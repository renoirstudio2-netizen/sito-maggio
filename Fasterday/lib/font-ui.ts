import { Inter } from 'next/font/google'

/**
 * Tipografia in uso: Inter.
 * È il fallback previsto dal design system finché i file licenziati di Aeonik
 * non sono in public/fonts. Per passare ad Aeonik basta cambiare l'import di
 * `fontUi` in app/layout.tsx e app/design/page.tsx con '@/lib/font-ui-aeonik'.
 */
export const fontUi = Inter({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-ui',
  display: 'swap',
})

export const fontInUso = 'Inter'

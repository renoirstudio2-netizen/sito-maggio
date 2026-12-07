import * as React from 'react'

import { cn } from '@/lib/utils'

export type Tono = 'neutro' | 'ok' | 'attenzione' | 'stop'

/**
 * Chip: pill con sfondo al 10% del colore, testo nella variante leggibile,
 * pallino nel colore pieno saturo.
 */
const toni: Record<Tono, { chip: string; punto: string }> = {
  neutro: { chip: 'bg-ink/[0.06] text-ink-2', punto: 'bg-ink-3' },
  ok: { chip: 'bg-ok/10 text-ok-ink', punto: 'bg-ok' },
  attenzione: { chip: 'bg-attenzione/10 text-attenzione-ink', punto: 'bg-attenzione' },
  stop: { chip: 'bg-stop/10 text-stop-ink', punto: 'bg-stop' },
}

export type ChipProps = React.HTMLAttributes<HTMLSpanElement> & {
  tono?: Tono
  punto?: boolean
}

export function Chip({ className, tono = 'neutro', punto = false, children, ...resto }: ChipProps) {
  const stile = toni[tono]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-meta font-medium',
        stile.chip,
        className,
      )}
      {...resto}
    >
      {punto ? <span aria-hidden className={cn('h-1.5 w-1.5 rounded-pill', stile.punto)} /> : null}
      {children}
    </span>
  )
}

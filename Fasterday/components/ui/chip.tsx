import * as React from 'react'

import { cn } from '@/lib/utils'

export type Tono = 'neutro' | 'ok' | 'attenzione' | 'stop'

/**
 * Chip: pill con sfondo al 10% del colore e testo pieno.
 * I colori di stato sono desaturati e vivono solo qui e nei badge.
 */
const toni: Record<Tono, string> = {
  neutro: 'bg-ink/[0.06] text-ink-2',
  ok: 'bg-[rgba(63,125,92,0.10)] text-ok',
  attenzione: 'bg-[rgba(176,125,43,0.10)] text-attenzione',
  stop: 'bg-[rgba(176,71,63,0.10)] text-stop',
}

export type ChipProps = React.HTMLAttributes<HTMLSpanElement> & {
  tono?: Tono
  punto?: boolean
}

export function Chip({ className, tono = 'neutro', punto = false, children, ...resto }: ChipProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-meta font-medium',
        toni[tono],
        className,
      )}
      {...resto}
    >
      {punto ? <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-current" /> : null}
      {children}
    </span>
  )
}

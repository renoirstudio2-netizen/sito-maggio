import * as React from 'react'

import { cn } from '@/lib/utils'

export type Semaforo = 'verde' | 'giallo' | 'rosso'

const stili: Record<Semaforo, { chip: string; punto: string; etichetta: string }> = {
  verde: { chip: 'bg-ok/10 text-ok-ink', punto: 'bg-ok', etichetta: 'Pronto' },
  giallo: { chip: 'bg-attenzione/10 text-attenzione-ink', punto: 'bg-attenzione', etichetta: 'Da chiarire' },
  rosso: { chip: 'bg-stop/10 text-stop-ink', punto: 'bg-stop', etichetta: 'Da rivedere' },
}

export type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & {
  semaforo: Semaforo
  etichetta?: string
}

/** Badge del semaforo: verde / giallo / rosso, tinta al 10% e pallino pieno. */
export function Badge({ semaforo, etichetta, className, ...resto }: BadgeProps) {
  const stile = stili[semaforo]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-meta font-medium',
        stile.chip,
        className,
      )}
      {...resto}
    >
      <span aria-hidden className={cn('h-1.5 w-1.5 rounded-pill', stile.punto)} />
      {etichetta ?? stile.etichetta}
    </span>
  )
}

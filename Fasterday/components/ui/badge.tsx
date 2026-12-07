import * as React from 'react'

import { cn } from '@/lib/utils'

export type Semaforo = 'verde' | 'giallo' | 'rosso'

const stili: Record<Semaforo, { classe: string; etichetta: string }> = {
  verde: { classe: 'bg-[rgba(63,125,92,0.10)] text-ok', etichetta: 'Pronto' },
  giallo: { classe: 'bg-[rgba(176,125,43,0.10)] text-attenzione', etichetta: 'Da chiarire' },
  rosso: { classe: 'bg-[rgba(176,71,63,0.10)] text-stop', etichetta: 'Da rivedere' },
}

export type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & {
  semaforo: Semaforo
  etichetta?: string
}

/** Badge del semaforo: verde / giallo / rosso, sempre in chip al 10%. */
export function Badge({ semaforo, etichetta, className, ...resto }: BadgeProps) {
  const stile = stili[semaforo]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-meta font-medium',
        stile.classe,
        className,
      )}
      {...resto}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-current" />
      {etichetta ?? stile.etichetta}
    </span>
  )
}

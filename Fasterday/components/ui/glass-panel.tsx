import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * Pannello di vetro: rgba(250,250,249,0.72) + blur 28px + saturate 1.15,
 * bordo bianco al 65% e riflesso interno. Usato per onboarding e prompt box.
 */
export function GlassPanel({ className, ...resto }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('glass rounded-card', className)} {...resto} />
}

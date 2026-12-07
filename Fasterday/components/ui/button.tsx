import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const stili = cva(
  [
    'inline-flex items-center justify-center gap-2 rounded-pill text-base font-medium',
    'transition disabled:pointer-events-none disabled:opacity-45',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
  ],
  {
    variants: {
      variante: {
        primario: 'h-10 px-5 bg-ink text-surface hover:bg-ink/90',
        secondario: 'h-10 px-5 bg-surface text-ink border border-line hover:bg-ink/[0.03]',
        fantasma: 'h-10 px-3 text-ink-2 hover:bg-ink/[0.04] hover:text-ink',
        icona: 'h-10 w-10 bg-ink text-surface hover:bg-ink/90',
        iconaTenue: 'h-10 w-10 bg-ink/[0.04] text-ink-2 hover:bg-ink/[0.07] hover:text-ink',
      },
    },
    defaultVariants: {
      variante: 'primario',
    },
  },
)

export type BottoneProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof stili> & {
    caricamento?: boolean
  }

export const Button = React.forwardRef<HTMLButtonElement, BottoneProps>(function Button(
  { className, variante, caricamento = false, disabled, children, ...resto },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(stili({ variante }), className)}
      disabled={disabled || caricamento}
      aria-busy={caricamento || undefined}
      {...resto}
    >
      {caricamento ? (
        <span
          aria-hidden
          className="h-3.5 w-3.5 animate-spin rounded-pill border-[1.5px] border-current border-t-transparent"
        />
      ) : null}
      {children}
    </button>
  )
})

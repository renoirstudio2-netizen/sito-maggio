import * as React from 'react'

import { cn } from '@/lib/utils'

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  errore?: string
}

/**
 * Input Fasterday: altezza 40, sfondo tenue, nessun bordo visibile,
 * focus ring 2px sul colore ink. L'errore è inline in 12px.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, errore, id, 'aria-describedby': descrittoDa, ...resto },
  ref,
) {
  const idErrore = errore && id ? `${id}-errore` : undefined
  const descrizione = [descrittoDa, idErrore].filter(Boolean).join(' ') || undefined

  return (
    <div className="w-full">
      <input
        ref={ref}
        id={id}
        aria-invalid={errore ? true : undefined}
        aria-describedby={descrizione}
        className={cn(
          'h-10 w-full rounded-input bg-ink/[0.04] px-3 text-base text-ink',
          'placeholder:text-ink-3 transition',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink',
          errore && 'ring-2 ring-stop/40',
          className,
        )}
        {...resto}
      />
      {errore ? (
        <p id={idErrore} className="mt-1.5 text-meta text-stop-ink">
          {errore}
        </p>
      ) : null}
    </div>
  )
})

export type LabelProps = React.LabelHTMLAttributes<HTMLLabelElement>

export function Label({ className, ...resto }: LabelProps) {
  return <label className={cn('text-meta font-medium text-ink', className)} {...resto} />
}

export function Campo({
  etichetta,
  htmlFor,
  errore,
  suggerimento,
  children,
}: {
  etichetta: string
  htmlFor: string
  errore?: string
  suggerimento?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex w-full flex-col gap-2">
      <Label htmlFor={htmlFor}>{etichetta}</Label>
      {children}
      {suggerimento && !errore ? <p className="text-meta text-ink-3">{suggerimento}</p> : null}
      {errore ? <p className="text-meta text-stop-ink">{errore}</p> : null}
    </div>
  )
}

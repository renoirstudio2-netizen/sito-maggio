import * as React from 'react'

import { cn } from '@/lib/utils'

/** Card: superficie #FAFAF9, radius 20, bordo tenue. */
export function Card({ className, ...resto }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-card border border-line bg-surface shadow-soft', className)}
      {...resto}
    />
  )
}

export function CardHeader({ className, ...resto }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1 p-5 pb-0', className)} {...resto} />
}

export function CardTitle({ className, ...resto }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('text-card font-medium text-ink', className)} {...resto} />
}

export function CardDescription({ className, ...resto }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-meta text-ink-2', className)} {...resto} />
}

export function CardContent({ className, ...resto }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...resto} />
}

export function CardFooter({ className, ...resto }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex items-center gap-2 p-5 pt-0', className)} {...resto} />
  )
}

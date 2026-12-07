import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Unisce classi condizionali risolvendo i conflitti Tailwind. */
export function cn(...classi: ClassValue[]) {
  return twMerge(clsx(classi))
}

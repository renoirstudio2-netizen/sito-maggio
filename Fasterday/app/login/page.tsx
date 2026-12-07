import type { Metadata } from 'next'
import { Sparkle } from 'lucide-react'

import { LoginForm } from '@/components/auth/login-form'

export const metadata: Metadata = { title: 'Accedi · Fasterday' }

export default function PaginaLogin() {
  return (
    <main className="h-dvh w-full overflow-hidden bg-beige p-3">
      <div className="grid h-full min-h-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Pannello sinistro: wordmark, email, codice */}
        <section className="flex h-full min-h-0 items-center justify-center overflow-hidden rounded-card bg-surface px-6 py-8">
          <div className="flex max-h-full w-full max-w-[360px] flex-col items-center overflow-y-auto py-1">
            <p className="text-hero font-medium uppercase tracking-[0.14em]">Fasterday</p>

            <div className="mt-9 w-full">
              <LoginForm />
            </div>

            <p className="mt-6 text-center text-meta leading-relaxed text-ink-2">
              Proseguendo accetti la nostra{' '}
              <a href="/privacy" className="underline decoration-ink-3 underline-offset-2">
                Privacy Policy
              </a>
              , che regola l&apos;uso del servizio
            </p>

            <div className="mt-auto flex items-center gap-1.5 pt-8 text-meta text-ink-3">
              <Sparkle size={14} strokeWidth={1.5} aria-hidden />
              <span>Serve aiuto per accedere?</span>
            </div>
          </div>
        </section>

        {/* Pannello destro: immagine (generata, da sostituire con la foto vera) */}
        <section className="relative hidden h-full overflow-hidden rounded-card lg:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/login.svg"
            alt="Interno con mensole in legno e ceramiche"
            className="h-full w-full object-cover"
          />
        </section>
      </div>
    </main>
  )
}

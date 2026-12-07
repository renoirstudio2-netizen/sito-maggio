import type { Metadata } from 'next'
import { Sparkle } from 'lucide-react'

import { LoginForm } from '@/components/auth/login-form'

export const metadata: Metadata = { title: 'Accedi · Fasterday' }

export default function PaginaLogin() {
  return (
    <main className="min-h-dvh bg-beige p-3">
      <div className="grid min-h-[calc(100dvh-24px)] grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Pannello sinistro: wordmark, email, codice */}
        <section className="relative flex items-center justify-center rounded-card bg-surface px-6 py-16">
          <div className="flex w-full max-w-[360px] flex-col items-center">
            <p className="text-hero font-medium uppercase tracking-[0.14em]">Fasterday</p>

            <div className="mt-12 w-full">
              <LoginForm />
            </div>

            <p className="mt-8 text-center text-meta leading-relaxed text-ink-2">
              Proseguendo accetti la nostra{' '}
              <a href="/privacy" className="underline decoration-ink-3 underline-offset-2">
                Privacy Policy
              </a>
              , che regola l&apos;uso del servizio
            </p>

            <div className="mt-auto flex items-center gap-1.5 pt-16 text-meta text-ink-3">
              <Sparkle size={14} strokeWidth={1.5} aria-hidden />
              <span>Serve aiuto per accedere?</span>
            </div>
          </div>
        </section>

        {/* Pannello destro: immagine (generata, da sostituire con la foto vera) */}
        <section className="relative hidden overflow-hidden rounded-card lg:block">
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

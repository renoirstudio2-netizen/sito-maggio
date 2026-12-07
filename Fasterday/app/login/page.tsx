import type { Metadata } from 'next'
import { Sparkle } from 'lucide-react'

import { LoginForm } from '@/components/auth/login-form'
import { PRIVACY_URL, SUPPORTO_URL } from '@/lib/link-esterni'

export const metadata: Metadata = { title: 'Accedi · Fasterday' }

export default async function PaginaLogin({
  searchParams,
}: {
  searchParams: Promise<{ da?: string }>
}) {
  const { da } = await searchParams
  // Dopo l'accesso si torna dove si voleva andare, ma solo su percorsi interni.
  const destinazione = da && da.startsWith('/') && !da.startsWith('//') ? da : '/'

  return (
    <main className="h-dvh w-full overflow-hidden bg-beige p-3">
      <div className="grid h-full min-h-0 min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Pannello sinistro: logo, email, password */}
        <section className="flex h-full min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-card bg-surface px-5 py-8 sm:px-6">
          <div className="flex max-h-full w-full min-w-0 max-w-[360px] flex-col items-center overflow-y-auto overflow-x-hidden py-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="Fasterday"
              width={209}
              height={36}
              className="h-9 w-auto max-w-full object-contain"
            />

            <div className="mt-8 w-full min-w-0">
              <LoginForm destinazione={destinazione} />
            </div>

            <p className="mt-6 text-center text-meta leading-relaxed text-ink-2">
              Proseguendo accetti la nostra{' '}
              <a
                href={PRIVACY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-ink-3 underline-offset-2 hover:text-ink"
              >
                Privacy Policy
              </a>
              , che regola l&apos;uso del servizio
            </p>

            <div className="mt-auto pt-8">
              <a
                href={SUPPORTO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-meta text-ink-3 transition hover:text-ink"
              >
                <Sparkle size={14} strokeWidth={1.5} aria-hidden />
                Serve aiuto per accedere?
              </a>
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

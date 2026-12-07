import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { GlassPanel } from '@/components/ui/glass-panel'

export default function Home() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <GlassPanel className="w-full max-w-[520px] p-10 text-center">
        <p className="text-hero font-medium uppercase tracking-[0.12em]">Fasterday</p>
        <p className="mt-3 text-base text-ink-2">
          Il reparto commerciale AI della tua azienda. Preventivo pronto in 5 minuti, e mai un prezzo
          che non si può dimostrare.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <Button disabled>Accedi</Button>
          <Link
            href="/design"
            className="inline-flex h-10 items-center gap-2 rounded-pill border border-line bg-surface px-5 text-base font-medium text-ink transition hover:bg-ink/[0.03]"
          >
            Design system
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
          </Link>
        </div>
        <p className="mt-10 text-meta text-ink-3">Setup del progetto completato · v0.1</p>
      </GlassPanel>
    </main>
  )
}

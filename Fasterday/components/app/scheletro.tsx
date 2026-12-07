/**
 * Scheletro condiviso dei caricamenti (P16): stessa forma della pagina, così
 * la navigazione mostra subito qualcosa invece di restare ferma.
 */
export function Scheletro({
  schede = 3,
  righe = 3,
}: {
  schede?: number
  righe?: number
}) {
  return (
    <main className="mx-auto w-full max-w-[1100px] animate-pulse px-5 py-8 md:px-8">
      <div className="h-7 w-48 rounded-input bg-ink/[0.06]" />
      <div className="mt-2 h-4 w-72 rounded-input bg-ink/[0.04]" />

      {schede > 0 ? (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: schede }).map((_, indice) => (
            <div key={indice} className="rounded-card border border-line bg-surface p-5">
              <div className="h-3 w-24 rounded bg-ink/[0.06]" />
              <div className="mt-3 h-6 w-20 rounded bg-ink/[0.08]" />
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-6 flex flex-col gap-2">
        {Array.from({ length: righe }).map((_, indice) => (
          <div key={indice} className="rounded-card border border-line bg-surface p-4">
            <div className="h-4 w-1/3 rounded bg-ink/[0.06]" />
            <div className="mt-2 h-3 w-1/2 rounded bg-ink/[0.04]" />
          </div>
        ))}
      </div>
    </main>
  )
}

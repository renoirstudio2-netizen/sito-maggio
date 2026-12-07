export default function Caricamento() {
  return (
    <main className="mx-auto w-full max-w-[1100px] animate-pulse px-5 py-8 md:px-8">
      <div className="h-8 w-64 rounded-input bg-ink/[0.06]" />
      <div className="mt-2 h-8 w-80 rounded-input bg-ink/[0.04]" />
      <div className="mt-7 h-[104px] rounded-card bg-ink/[0.04]" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((indice) => (
          <div key={indice} className="h-[132px] rounded-card bg-ink/[0.04]" />
        ))}
      </div>
      <div className="mt-8 flex flex-col gap-2">
        <div className="h-5 w-32 rounded-input bg-ink/[0.06]" />
        {[0, 1, 2].map((indice) => (
          <div key={indice} className="h-16 rounded-card bg-ink/[0.04]" />
        ))}
      </div>
    </main>
  )
}

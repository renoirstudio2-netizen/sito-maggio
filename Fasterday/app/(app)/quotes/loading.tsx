export default function Caricamento() {
  return (
    <main className="mx-auto w-full max-w-[1100px] animate-pulse px-5 py-8 md:px-8">
      <div className="h-7 w-48 rounded-input bg-ink/[0.06]" />
      <div className="mt-2 h-4 w-72 rounded-input bg-ink/[0.04]" />
      <div className="mt-6 flex flex-col gap-2">
        {[0, 1, 2, 3].map((indice) => (
          <div key={indice} className="h-[76px] rounded-card bg-ink/[0.04]" />
        ))}
      </div>
    </main>
  )
}

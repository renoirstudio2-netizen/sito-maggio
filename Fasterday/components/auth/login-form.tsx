'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { clientBrowser } from '@/lib/db/client'

type Passo = 'email' | 'codice'

const ATTESA_REINVIO = 30

export function LoginForm({ destinazione = '/' }: { destinazione?: string }) {
  const router = useRouter()
  const supabase = React.useMemo(() => clientBrowser(), [])

  const [passo, setPasso] = React.useState<Passo>('email')
  const [email, setEmail] = React.useState('')
  const [cifre, setCifre] = React.useState<string[]>(Array(6).fill(''))
  const [errore, setErrore] = React.useState<string | null>(null)
  const [caricamento, setCaricamento] = React.useState(false)
  const [secondi, setSecondi] = React.useState(0)

  const riferimenti = React.useRef<Array<HTMLInputElement | null>>([])

  React.useEffect(() => {
    if (secondi <= 0) return
    const timer = window.setTimeout(() => setSecondi((valore) => valore - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [secondi])

  React.useEffect(() => {
    if (passo === 'codice') riferimenti.current[0]?.focus()
  }, [passo])

  async function inviaEmail(evento?: React.FormEvent) {
    evento?.preventDefault()
    setErrore(null)
    setCaricamento(true)

    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: true,
        emailRedirectTo: `${window.location.origin}/auth/callback?da=${encodeURIComponent(destinazione)}`,
      },
    })

    setCaricamento(false)

    if (error) {
      setErrore("Non siamo riusciti a inviare il codice. Controlla l'indirizzo e riprova.")
      return
    }

    setCifre(Array(6).fill(''))
    setSecondi(ATTESA_REINVIO)
    setPasso('codice')
  }

  async function verifica(codice: string) {
    setErrore(null)
    setCaricamento(true)

    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: codice,
      type: 'email',
    })

    setCaricamento(false)

    if (error) {
      setErrore('Codice non valido o scaduto. Controlla l’email oppure richiedine un altro.')
      setCifre(Array(6).fill(''))
      riferimenti.current[0]?.focus()
      return
    }

    router.replace(destinazione)
    router.refresh()
  }

  function aggiornaCifra(indice: number, valore: string) {
    const soloCifre = valore.replace(/\D/g, '')

    if (!soloCifre) {
      setCifre((precedenti) => precedenti.map((cifra, i) => (i === indice ? '' : cifra)))
      return
    }

    setCifre((precedenti) => {
      const copia = [...precedenti]
      for (let offset = 0; offset < soloCifre.length; offset += 1) {
        if (indice + offset < 6) copia[indice + offset] = soloCifre[offset]
      }
      return copia
    })

    const prossimo = Math.min(indice + soloCifre.length, 5)
    riferimenti.current[prossimo]?.focus()
  }

  function incolla(evento: React.ClipboardEvent<HTMLInputElement>) {
    const testo = evento.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!testo) return
    evento.preventDefault()
    setCifre(Array.from({ length: 6 }, (_, i) => testo[i] ?? ''))
    riferimenti.current[Math.max(testo.length - 1, 0)]?.focus()
    if (testo.length === 6) void verifica(testo)
  }

  function tasti(evento: React.KeyboardEvent<HTMLInputElement>, indice: number) {
    if (evento.key === 'Backspace' && !cifre[indice] && indice > 0) {
      riferimenti.current[indice - 1]?.focus()
    }
    if (evento.key === 'ArrowLeft' && indice > 0) riferimenti.current[indice - 1]?.focus()
    if (evento.key === 'ArrowRight' && indice < 5) riferimenti.current[indice + 1]?.focus()
  }

  if (passo === 'email') {
    return (
      <form onSubmit={inviaEmail} className="flex w-full flex-col gap-2" noValidate>
        <label htmlFor="email" className="text-base font-medium text-ink">
          Email
        </label>
        <Input
          id="email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="tu@azienda.it"
          value={email}
          onChange={(evento) => setEmail(evento.target.value)}
          errore={errore ?? undefined}
          required
        />
        <Button
          type="submit"
          className="mt-4 w-full"
          caricamento={caricamento}
          disabled={!email.trim()}
        >
          Continua
        </Button>
      </form>
    )
  }

  const codice = cifre.join('')

  return (
    <form
      onSubmit={(evento) => {
        evento.preventDefault()
        if (codice.length === 6) void verifica(codice)
      }}
      className="flex w-full flex-col"
      noValidate
    >
      <p className="text-base font-medium text-ink">Inserisci il codice</p>
      <p className="mt-1 text-meta text-ink-2">
        Abbiamo inviato un codice a 6 cifre a <strong className="text-ink">{email}</strong>
      </p>

      <div className="mt-4 flex items-center justify-between gap-2" onPaste={incolla}>
        {cifre.map((cifra, indice) => (
          <input
            key={indice}
            ref={(elemento) => {
              riferimenti.current[indice] = elemento
            }}
            value={cifra}
            onChange={(evento) => aggiornaCifra(indice, evento.target.value)}
            onKeyDown={(evento) => tasti(evento, indice)}
            inputMode="numeric"
            autoComplete={indice === 0 ? 'one-time-code' : 'off'}
            aria-label={`Cifra ${indice + 1} di 6`}
            aria-invalid={errore ? true : undefined}
            maxLength={6}
            className="h-12 w-full rounded-input bg-ink/[0.04] text-center text-card font-medium text-ink transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          />
        ))}
      </div>

      {errore ? (
        <p className="mt-2 text-meta text-stop-ink" role="alert">
          {errore}
        </p>
      ) : null}

      <Button
        type="submit"
        className="mt-4 w-full"
        caricamento={caricamento}
        disabled={codice.length !== 6}
      >
        Entra
      </Button>

      <div className="mt-3 flex items-center justify-between text-meta">
        {secondi > 0 ? (
          <span className="text-ink-3">Reinvia il codice tra {secondi}s</span>
        ) : (
          <button
            type="button"
            onClick={() => void inviaEmail()}
            className="text-ink-2 underline decoration-ink-3 underline-offset-2 hover:text-ink"
          >
            Reinvia il codice
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setPasso('email')
            setErrore(null)
          }}
          className="text-ink-2 underline decoration-ink-3 underline-offset-2 hover:text-ink"
        >
          Usa un&apos;altra email
        </button>
      </div>
    </form>
  )
}

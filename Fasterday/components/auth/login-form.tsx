'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { clientBrowser } from '@/lib/db/client'

type Passo = 'email' | 'password'

function destinazioneDaUrl(): string {
  if (typeof window === 'undefined') return '/'
  const da = new URLSearchParams(window.location.search).get('da')
  return da && da.startsWith('/') && !da.startsWith('//') ? da : '/'
}

export function LoginForm() {
  const router = useRouter()
  const supabase = React.useMemo(() => clientBrowser(), [])

  const [passo, setPasso] = React.useState<Passo>('email')
  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [errore, setErrore] = React.useState<string | null>(null)
  const [avviso, setAvviso] = React.useState<string | null>(null)
  const [caricamento, setCaricamento] = React.useState(false)

  const campoPassword = React.useRef<HTMLInputElement | null>(null)

  React.useEffect(() => {
    if (passo === 'password') campoPassword.current?.focus()
  }, [passo])

  function avanti(evento: React.FormEvent) {
    evento.preventDefault()
    setErrore(null)
    setAvviso(null)
    setPasso('password')
  }

  async function entra(evento: React.FormEvent) {
    evento.preventDefault()
    setErrore(null)
    setAvviso(null)

    if (password.length < 6) {
      setErrore('La password deve avere almeno 6 caratteri.')
      return
    }

    setCaricamento(true)

    const accesso = await supabase.auth.signInWithPassword({ email: email.trim(), password })

    if (!accesso.error) {
      router.replace(destinazioneDaUrl())
      router.refresh()
      return
    }

    // Primo accesso: se le credenziali non esistono, creiamo l'account con questa password.
    if (/invalid login credentials/i.test(accesso.error.message)) {
      const iscrizione = await supabase.auth.signUp({ email: email.trim(), password })

      if (!iscrizione.error && iscrizione.data.session) {
        router.replace(destinazioneDaUrl())
        router.refresh()
        return
      }

      if (!iscrizione.error && !iscrizione.data.session) {
        setAvviso(
          "Account creato. Ti abbiamo inviato un link di conferma: aprilo, poi torna qui e accedi con la password che hai scelto.",
        )
        setCaricamento(false)
        return
      }

      setErrore('Password non corretta per questo indirizzo.')
      setCaricamento(false)
      return
    }

    setErrore(accesso.error.message)
    setCaricamento(false)
  }

  if (passo === 'email') {
    return (
      <form onSubmit={avanti} className="flex w-full min-w-0 flex-col gap-2" noValidate>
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
          required
        />
        <Button type="submit" className="mt-4 w-full" disabled={!email.trim()}>
          Continua
        </Button>
      </form>
    )
  }

  return (
    <form onSubmit={entra} className="flex w-full min-w-0 flex-col gap-2" noValidate>
      <label htmlFor="password" className="text-base font-medium text-ink">
        Password
      </label>
      <Input
        ref={campoPassword}
        id="password"
        type="password"
        name="password"
        autoComplete="current-password"
        placeholder="La tua password"
        value={password}
        onChange={(evento) => setPassword(evento.target.value)}
        errore={errore ?? undefined}
        required
      />

      {avviso ? (
        <p className="mt-1.5 text-meta text-ink-2" role="status">
          {avviso}
        </p>
      ) : null}

      <Button
        type="submit"
        className="mt-4 w-full"
        caricamento={caricamento}
        disabled={!password || Boolean(avviso)}
      >
        Entra
      </Button>

      <div className="mt-3 flex items-center justify-between text-meta">
        <span className="truncate text-ink-3">{email}</span>
        <button
          type="button"
          onClick={() => {
            setPasso('email')
            setErrore(null)
            setAvviso(null)
            setPassword('')
          }}
          className="shrink-0 text-ink-2 underline decoration-ink-3 underline-offset-2 hover:text-ink"
        >
          Usa un&apos;altra email
        </button>
      </div>
    </form>
  )
}

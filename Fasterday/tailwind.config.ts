import type { Config } from 'tailwindcss'

/**
 * Token del design system Fasterday.
 * Le variabili CSS vivono in app/globals.css (:root); qui sono mappate
 * in classi Tailwind così nessun componente scrive colori a mano.
 */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        beige: 'var(--beige)',
        surface: 'var(--surface)',
        ink: {
          DEFAULT: 'rgb(var(--ink-rgb) / <alpha-value>)',
          2: 'var(--ink-2)',
          3: 'var(--ink-3)',
        },
        line: 'var(--line)',
        glass: 'var(--glass)',
        ok: {
          DEFAULT: 'rgb(var(--ok-rgb) / <alpha-value>)',
          ink: 'var(--ok-ink)',
        },
        attenzione: {
          DEFAULT: 'rgb(var(--attenzione-rgb) / <alpha-value>)',
          ink: 'var(--attenzione-ink)',
        },
        stop: {
          DEFAULT: 'rgb(var(--stop-rgb) / <alpha-value>)',
          ink: 'var(--stop-ink)',
        },
      },
      borderRadius: {
        input: '12px',
        card: '20px',
        pill: '999px',
      },
      borderColor: {
        glass: 'var(--glass-border)',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(20,20,19,0.04), 0 12px 32px -8px rgba(20,20,19,0.10)',
        inset: 'inset 0 1px 0 rgba(255,255,255,0.8)',
      },
      backdropBlur: {
        glass: '28px',
      },
      fontFamily: {
        ui: ['var(--font-ui)', 'Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        meta: ['12px', { lineHeight: '16px' }],
        base: ['13px', { lineHeight: '20px' }],
        card: ['15px', { lineHeight: '22px' }],
        page: ['20px', { lineHeight: '26px', letterSpacing: '-0.01em' }],
        hero: ['28px', { lineHeight: '34px', letterSpacing: '-0.01em' }],
      },
      spacing: {
        0.5: '2px',
        1.5: '6px',
        18: '72px',
        29: '116px',
        58: '232px',
      },
      transitionDuration: {
        DEFAULT: '160ms',
      },
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
}

export default config

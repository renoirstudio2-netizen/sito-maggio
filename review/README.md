# Pagina recensioni · renoir.site/review

Form pubblico + pannello privato + API serverless. Nessuna build: file statici e una funzione Node.

## Architettura

```
Browser (form)          →  POST /api/review            →  Supabase
Browser (pannello)      →  GET  /api/review + password →  Supabase
```

**Nessuna chiave Supabase è nel browser.** La `secret key` sta solo nelle env var di Vercel:

| Variabile | Dove |
|---|---|
| `SUPABASE_URL` | Vercel → Settings → Environment Variables |
| `SUPABASE_SECRET_KEY` | idem (Production, Preview, Development) |

Progetto Supabase: `dpaozbuopkmevvjyscnh` (Renoir).

## File

| Percorso | Cosa fa |
|---|---|
| `api/review.js` | POST (salva, validazione + honeypot + rate limit) · GET (elenca, con password) |
| `review/index.html` | Form multi-step (intro → dati → 3 domande → consenso → conferma) |
| `review/review.css` · `review.js` | Stile (font Aeonik locali, responsive) e logica del form |
| `review/config.js` | Solo `endpoint: "/api/review"` |
| `review/admin/index.html` · `admin.css` · `admin.js` | Pannello recensioni |
| `review/supabase-setup.sql` | Schema DB (già applicato) — per riferimento |

## API

**POST /api/review** — pubblico
```json
{ "nome": "...", "email": "...", "azienda": "...", "esperienza": "...",
  "nps": 9, "criticita": null, "pubblicazione": "si_con_nomi" }
```
Risposte: `201` salvata · `400` campi non validi (con `fields`) · `429` troppe richieste · `502` errore upstream.
Honeypot `website`: se compilato risponde `201` senza salvare.

**GET /api/review** — privato, header `x-admin-password`
Risposte: `200` array JSON · `401` password errata · `502` errore upstream.

## Database

- `public.review_submissions` — 12 colonne; RLS attiva, insert pubblico, **lettura negata** via `anon`.
- `public.review_config` — `admin_password` usata dall'API per autorizzare il pannello.
- `public.review_admin_list(p_password)` — RPC `security definer` (usata solo internamente).

Cambio password pannello:

```sql
update public.review_config set value = 'nuova-password' where key = 'admin_password';
```

## URL

- Form: `/review`
- Pannello: `/review/admin` (noindex)

## Sicurezza

- La `secret key` bypassa la RLS: **non deve mai comparire nel codice o in chat**. Se viene esposta, rigenerala da
  Supabase → Settings → API Keys.
- Il pannello non ha rate limiting: usa una password lunga e non riutilizzata.
- `vercel.json`: cache `immutable` sugli asset con hash, `noindex` sul pannello.

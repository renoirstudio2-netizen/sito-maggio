# AUDIT.md — Customermates come base per Fasterday v3

*F0 del piano v3. Sola lettura, nessuna modifica al codice. Repo clonato in
`/Users/amine/Documents/GitHub/customermates-upstream` (depth 1).*

---

## ⚠️ 0. La scoperta che cambia la decisione: NON è AGPL

Il prompt v3 parte dal presupposto «open-core AGPL-3.0-only, puoi venderlo come servizio».
**È falso.** Il repo dichiara:

- `LICENSING.md`: *«source-available and fair-code … two licences apply: the **Sustainable Use
  License** for the code base and the Customermates Enterprise License for the folder `ee/`»*.
- `LICENSE.md`, Sustainable Use License (stile n8n), clausola decisiva:
  - *«You may use or modify the software only **for your own internal business purposes** or for
    non-commercial or personal use. You may distribute the software or provide it to others **only
    if you do so free of charge for non-commercial purposes**»*.

**Traduzione per Fasterday:** vendere Fasterday come SaaS costruito sul loro codice **viola la
licenza**. Non è una questione di copyleft da rispettare: è un uso vietato. E la parte che
ci servirebbe di più — agente, messaggistica, routine, calendario — sta in **`ee/`** con licenza
Enterprise a pagamento (`ee/LICENSE.md`).

Strade reali:
1. **Accordo commerciale** con Customermates (costo da negoziare) → solo allora F1–F11 hanno senso.
2. **Riscrittura pulita**: il loro prodotto come riferimento d'uso, librerie OSS (MIT/Apache), zero
   righe copiate. Il file v3 stesso la prevede come alternativa; con questa licenza è la via
   principale.
3. Uso «interno» del fork: incompatibile con l'obiettivo commerciale, scartato.

*Nota legale: non è un parere legale, da far verificare. Il testo della licenza però è univoco.*

**Raccomandazione:** percorso 2. Costo e rischio di gran lunga inferiori (vedi §10).

---

## 1. Albero del repository e responsabilità

| Cartella | Contenuto | Responsabilità |
|---|---|---|
| `app/` | Route handlers, pagine Next, proxy i18n | Shell dell'app |
| `components/` | Componenti condivisi stile shadcn/Radix | UI di base |
| `core/` | Config, logger, ai, auth, db, events, workflow | Infrastruttura |
| `features/` | ~45 moduli verticali (records, messaging, agent, wiki, onboarding…) | Logica di dominio |
| `prisma/` | Schema + migrazioni | Dati |
| `i18n/` | next-intl: registry, traduzioni | Lingue |
| `tests/`, `__tests__/` | **Test di convenzioni** architetturali + unit | Qualità |
| `ee/` | **1109 file TS**: agent-chat, agent-runtime, agent-keys, routines, automation-compose, messaging, calendar, operator, subscription, wiki… | **Funzioni a pagamento** |
| `scripts/`, `styles/`, `docs/`, `constants/`, `templates/`, `packages/`, `plugins/`, `content/`, `hooks/` | Tooling e supporto | — |

Il cuore del CRM è un **motore di «record» generico**: `RecordTypeDefinition`,
`RecordFieldDefinition`, `CrmRecord`, `RecordValue`, `RecordLink`, `RecordStageRow`,
`RecordSchemaRevision`, `RecordEventSubscription`… Clienti e trattative **non sono tabelle
dedicate**: sono configurazioni di quel motore. Potente (campi personalizzati, viste, stage) ma è
il pezzo più complesso da rimappare — e per una PMI italiana è quasi over-engineering.

## 2. Convenzioni architetturali

- ESLint severo: `--max-warnings 0` con plugin import/unused-imports/jsx-a11y/better-tailwindcss.
- **Test di convenzioni** in `tests/conventions/` (esempi reali: `access-where-composition`,
  `account-state-routes`, `agent-client-payload-boundary`, `proxy-locales`) che **verificano il
  codice contro le regole**, non solo la logica.
- Stile del repo: feature-slices, livelli UI → store → servizi, store **MobX** (`mobx-react-lite`),
  niente Prisma dai componenti client.
- Impatto per noi: un fork richiede di **adottare MobX + il motore di record** per non combattere
  le convenzioni; la riscrittura resta sulla nostra griglia (Server Components, no store globale).


## 3. Inventario UI e dipendenze

| Funzione | Libreria | Note |
|---|---|---|
| Tabelle avanzate | TanStack Table 8 | records, data-view |
| Kanban + drag&drop | dnd-kit 6/10 | stage rows |
| Editor testo | Tiptap 3 | messaging, wiki |
| Dashboard a widget | react-grid-layout 2 | widget |
| Command palette | feature dedicata | command-palette |
| Chat/agente AI | AI SDK 4 + **MCP** | parte del runtime è in `ee/` |
| Form pubblici | public-form + PublicFormSubmission | acquisition |
| Campi personalizzati | RecordFieldDefinition | records |

Gran parte delle funzioni di punta ha il motore **in `ee/`**: da NON usare senza licenza.

## 4. Schema Prisma

- **116 modelli**. Multi-tenant con **`companyId` nullable** (pattern `Company`): isolamento
  **applicativo** (ogni query filtra), non RLS come da nostra v1 — confermato dal test
  `access-where-composition`.
- Ruoli e permessi: `UserRole`, `RolePermission`, `RecordTypeGrant`.
- I modelli che il piano v3 richiede (Product, PriceEntry, PricingRule, Request, Quote, QuoteLine,
  QuoteOption, MailAccount, MailMessage, Sequence, FollowUp, ChatThread, ChatMessage) **non
  esistono**: si costruiscono, e vanno collegati al motore di record (Deal, Company, Task).

## 5. Autenticazione, API, AI

- **Better Auth 1.6** (email+codice, API key, OAuth): `AuthUser/AuthSession/AuthAccount` già in
  schema. Compatibile con Supabase **solo come Postgres** (Prisma 7 + `@prisma/adapter-pg`).
- OpenAPI generato (`openapi:generate`), webhook in entrata/uscita.
- AI: AI SDK 4 (OpenAI/Anthropic/Google) + **MCP**; agent con approval, run e tool-receipt — ma il
  **runtime è in `ee/`**. Fuori da `ee/` restano `features/mcp-tools` e i registri.
- Email di sistema: **Resend**.

## 6. Workflow e job

`@ai-sdk/workflow`, feature `agent-jobs`, `automation-rules`, e `Routine`/`RoutineRun` (in `ee/`).
C'è uno **sistema di workflow proprio** (`workflow:setup`): nel fork è la via per la
sincronizzazione posta ogni 2 minuti e per le sequenze. Nella riscrittura restano i nostri
cron `pg_cron`.

## 7. `ee/` — cosa NON si usa

Cartelle: `agent-chat`, `agent-runtime`, `agent-keys`, `automation-compose`, `calculation-draft`,
`calendar`, `command-resolver`, `lifecycle`, `messaging`, `operator`, `record-file-index`,
`routines`, `scripts`, `subscription`, `wiki-crawl`, `wiki-retrieval`, `workspace-setup` —
**1109 file TS** con `ee/LICENSE.md` commerciale. Da conservare comunque:
`LICENSE.md`, `LICENSING.md`, `TRADEMARK.md`, `THIRD_PARTY_LICENSES.md`, `NOTICE`.
C'è anche `plugins/cursor/LICENSE` dedicata ai plugin Cursor.

## 8. Lingue

`i18n/locales`: **en, nl, de, pl, pt** (registry + proxy per i cookie di locale). L'italiano si
aggiunge con `it.json` + voce nel registry; ci sono test dedicati (`proxy-locales`).

## 9. Build e deploy

- Node **^24.15**, Yarn, **Next build con webpack e heap 9216 MB** (lint fino a 12 GB).
- **Vercel Hobby (4 GB) non regge la build**: serve Pro o **Docker** (Dockerfile incluso).
- Cinque generazioni pre-build (openapi, docs, mcp-card, templates, prisma) → pipeline fragile.

## 10. Mappa Customermates → Fasterday e sforzo

| Customermates | Fasterday | Verdetto |
|---|---|---|
| Company / CrmRecord | Clienti (Radar) | Riusare il **concetto**, non il motore |
| Contact | Referenti | idem |
| Deal + RecordStageRow | Trattative kanban | idem (kanban dnd-kit, MIT) |
| Messaging / Calendar (**ee**) | Posta e calendario | **vietato**: teniamo il nostro MailConnector |
| Agent (**ee**) + MCP | Agente P17/P18 | **vietato**: teniamo il nostro |
| Wiki | Memoria aziendale | concetto sì, codice no |
| Widget dashboard | Dashboard | react-grid-layout (MIT) sì |
| Motore record / campi personalizzati | — | **da non portare**: over-engineering |

### Stime indicative (un dev)

| Fase | A) Fork (se accordo) | B) Riscrittura pulita |
|---|---|---|
| F1 fork + build | 2–4 gg (heap 9 GB) | — |
| F2 rebrand + DS + italiano | 3–5 gg | 1–2 gg (v1 ce l'ha) |
| F3 modello dati | 5–8 gg | 2 gg (migrazioni nostre) |
| F4 motore prezzi + AI | 4–6 gg | 0,5 gg (moduli v1) |
| F5 CRM → reparto | 8–15 gg (motore record) | 2–3 gg (P12/P24 fatto) |
| F6 preventivi | 6–10 gg | 1–2 gg (fatto) |
| F7 posta | 5–8 gg | 0,5 gg (route C fatta) |
| F8 agente + chat | 6–10 gg (runtime in ee) | 0–1 gg (fatto) |
| F9 memoria | 4–6 gg | 1 gg (import fatto) |
| F10 dashboard | 3–5 gg | 1 gg |
| F11 qualità | 3–4 gg | 1–2 gg |
| **Totale** | **~50–80 gg + licenza** | **~10–14 gg, zero rischi** |

---

## Conclusione operativa

Il fork **non è consentito** per il nostro modello di business senza accordo. Due strade:

**A) Accordo commerciale con Customermates** → poi si riesamina F1 col loro green-light. Da
negoziare: costo + cosa copre (messaging, agent runtime, calendario).

**B) Riscrittura pulita (consigliata)**: teniamo Fasterday v1 come base (già a P25), assorbiamo le
idee che valgono — command palette, widget dashboard con react-grid-layout, Tiptap per i testi,
campi personalizzati solo dove servono, MCP per collegare agenti esterni, briefing mattutino — e
continuiamo col nostro piano (P26–P28 restano validi). Tutte le librerie necessarie sono
MIT/Apache: nessun vincolo legale.

Decidi la strada: **A** (preparo io la richiesta con l'elenco di ciò che ci serve) oppure
**B** (proseguo subito, adattando F5–F11 al nostro codice).

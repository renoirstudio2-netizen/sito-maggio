# Fasterday — Piano di costruzione per Cursor

L'AI pensata per gli uffici commerciali · v1 · dicembre 2026

## 1. Cosa stiamo costruendo

Fasterday è il reparto commerciale AI di un'azienda B2B: riceve le richieste dei clienti, prepara il preventivo giusto sul listino dell'azienda, lo fa approvare in un tocco, ricontatta chi non risponde e mostra quanto vale la pipeline.

Promessa in una frase: **preventivo pronto in 5 minuti, e mai un prezzo che non si può dimostrare.**

Principio guida: **l'AI legge e propone, il codice calcola, l'umano approva.** Il motore dei prezzi è deterministico e ogni riga del preventivo cita la sua fonte.

## 2. Funzionalità iniziali (MVP)

1. **Inbox richieste**: indirizzo email dedicato in inoltro, caricamento manuale (PDF, Excel, foto) e modulo web. Ogni richiesta diventa un'opportunità.
2. **Comprensione della richiesta**: estrae cliente, articoli, quantità, misure, materiali, urgenza e condizioni, e segnala ciò che manca.
3. **Knowledge base commerciale**: import di listini (Excel/CSV), regole di sconto, margini minimi, spedizioni, condizioni di vendita, preventivi passati.
4. **Motore preventivi**: abbina gli articoli al catalogo, calcola i prezzi con regole deterministiche, mostra fonti e margine, assegna il semaforo (verde, giallo, rosso).
5. **Approvazione e invio**: schermata di revisione, modifica rapida, PDF con il marchio dell'azienda, invio email in un tocco.
6. **Follow-up agent**: a 3 e 7 giorni (configurabili) prepara follow-up personalizzati da approvare; si ferma se il cliente risponde.
7. **Pipeline e dashboard**: Nuova → In lavorazione → Preventivo inviato → Negoziazione → Vinta/Persa; offerte aperte, recuperate, tempo medio di risposta, offerte sotto soglia di margine.
8. **Il tuo commerciale (chat)**: barra di comando in home per domande sui dati («quali offerte sono ferme da 5 giorni?») e bozze di follow-up. Solo lettura e bozze, mai invii automatici.

**Fuori dall'MVP:** portale clienti, agente vocale, conversione preventivo→ordine, integrazioni con i gestionali, WhatsApp (l'attivazione Meta richiede giorni), multi-lingua, app mobile.

## 3. Design system

Incolla questo blocco come primo prompt e salvalo come regola permanente in `.cursor/rules/design.mdc`.

```
STILE FASTERDAY. Riferimento visivo: Legora. Pulito, sobrio, molto Apple.

COLORI (CSS variables su :root, mappate in tailwind.config)
--bg: #EDE8E4        sfondo app
--surface: #FAFAF9   card, pannelli, input
--ink: #141413       testo e bottoni primari
--ink-2: rgba(20,20,19,0.62)   testo secondario
--ink-3: rgba(20,20,19,0.38)   placeholder, meta
--line: rgba(20,20,19,0.08)    bordi e divisori
--glass: rgba(250,250,249,0.72) con backdrop-filter: blur(28px) saturate(1.15)
bordo glass: 1px solid rgba(255,255,255,0.65) + box-shadow inset 0 1px 0 rgba(255,255,255,0.8)
ombra: 0 1px 2px rgba(20,20,19,0.04), 0 12px 32px -8px rgba(20,20,19,0.10)
Solo per semaforo e badge di stato, versioni desaturate: ok #3F7D5C, attenzione #B07D2B, stop #B0473F, sempre in chip con sfondo al 10% dello stesso colore.

TIPOGRAFIA: Aeonik (font commerciale: carica con next/font/local i file woff2 400 e 500 da /public/fonts; fallback Inter in sviluppo).
Scala: 12px meta e label, 13px testo base e UI, 15px titoli card, 20px titoli pagina (massimo), 28px solo il saluto in home.
Pesi 400 e 500, mai bold. Letter-spacing -0.01em sui titoli. Importi con tabular-nums.

FORME: radius 12 su input e bottoni, 20 su card e pannelli, 999 su pill e chip.
Bottone primario: pill #141413, testo #FAFAF9, altezza 40. Secondario: surface con bordo --line.
Input: altezza 40, sfondo rgba(20,20,19,0.04), nessun bordo visibile, focus ring 2px --ink.
Spaziatura su griglia da 4px. Nessun gradiente colorato, nessuna ombra dura.
Movimento: 160ms ease-out, hover leggeri, nessuna animazione vistosa.
Icone: Lucide, stroke 1.5, 16px. Testi in italiano, tono sobrio, niente emoji.
```

## 4. Stack e regole di progetto

- Next.js (App Router), TypeScript strict, Tailwind, componenti shadcn/ui personalizzati sui token sopra
- Supabase in regione UE (Auth, Postgres, Storage, RLS) e deploy su Vercel
- Anthropic API per estrazione e testi; modello in variabile `ANTHROPIC_MODEL`
- Resend per l'invio e inbound email parsing (Postmark o Resend inbound)
- `@react-pdf/renderer` per i PDF, Zod per ogni schema, Vitest per i test, importi sempre in centesimi interi

Regole che valgono per ogni prompt:

1. L'LLM non calcola mai un prezzo.
2. Ogni riga di preventivo ha un campo `source` (riga di listino e regole applicate).
3. Nessuna chiave API nel client.
4. Multi-tenant: ogni tabella ha `organization_id` e RLS attiva.
5. `audit_log` su ogni azione rilevante.
6. UI in italiano, importi in EUR formato it-IT.
7. Nessuna email parte senza approvazione finché l'organizzazione non attiva l'autopilot per quella categoria.

## 5. Prompt per Cursor, in ordine

### P0. Setup del progetto

```
Crea un progetto Next.js (App Router) con TypeScript strict, Tailwind, shadcn/ui, Supabase client (supabase-js + @supabase/ssr), Zod, Vitest, Lucide. Struttura: /app, /components, /lib (db, ai, pricing, pdf, email), /supabase/migrations, /tests. Crea .env.example con SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, ANTHROPIC_MODEL, RESEND_API_KEY, INBOUND_EMAIL_DOMAIN, APP_URL. Applica il design system di Fasterday (token, font Aeonik con fallback Inter, componenti Button, Input, Card, GlassPanel, Chip, Badge) e crea la pagina /design con tutti i componenti per verificarli a colpo d'occhio. Salva le regole di stile in .cursor/rules/design.mdc.
```

### P1. Schema database e sicurezza

```
Scrivi le migrazioni Supabase per queste tabelle, tutte con organization_id, created_at, updated_at, e RLS che permette l'accesso solo ai membri dell'organizzazione:
organizations, memberships (user_id, organization_id, role: owner|member), customers, products (sku, name, description, uom, attributes jsonb, variants jsonb), price_entries (product_id, unit_price_cents, min_qty, valid_from, valid_to), pricing_rules (type: customer_discount|volume_tier|shipping|lead_time|surcharge|margin_floor, params jsonb, priority, active), commercial_terms (payment_terms, validity_days, delivery_terms, notes_legal), requests (source: email|upload|form, raw jsonb, files, status, customer_id, received_at), opportunities (request_id, customer_id, stage, value_cents, owner_id), quotes (opportunity_id, version, status: draft|approved|sent|accepted|rejected|expired, traffic_light: green|yellow|red, subtotal_cents, vat_cents, total_cents, margin_bps, valid_until), quote_lines (quote_id, product_id, description, qty, unit_price_cents, line_total_cents, cost_cents, source jsonb, confidence), messages (direction, channel, subject, body, thread_id), followups (quote_id, due_at, draft_body, status: pending|approved|sent|skipped), settings (autopilot jsonb, followup_days int[], business_hours), audit_log (actor, action, entity, entity_id, diff jsonb), eval_cases (input jsonb, expected jsonb). Aggiungi indici utili, tipi TypeScript generati e uno script seed con un'azienda demo (serramenti) e 40 prodotti realistici.
```

### P2. Pagina di login

```
Crea /login con layout a due colonne e sfondo pagina #EDE8E4 con 12px di margine. Entrambe le colonne hanno radius 20.
SINISTRA (pannello #FAFAF9): al centro verticale il wordmark FASTERDAY (testo in Aeonik 500, 28px, maiuscolo, tracking leggero), 48px sotto l'etichetta Email (13px, 500), l'input (placeholder tu@azienda.it), il bottone pill nera Continua a tutta larghezza (max 360px). Sotto, in 12px --ink-2: «Proseguendo accetti la nostra Privacy Policy, che regola l'uso del servizio» con link sottolineato. In fondo al pannello, centrato, una piccola stella a quattro punte e il testo «Serve aiuto per accedere?» in 12px --ink-3.
DESTRA: immagine /public/login.jpg a tutta altezza con object-cover e radius 20, un interno caldo con scaffali, ceramiche e legno, coerente con #EDE8E4 (usa un'immagine di nostra proprietà o generata, non una di altri brand). Su mobile la colonna destra è nascosta.
FLUSSO: passo 1, email → supabase.auth.signInWithOtp. Passo 2, nello stesso pannello compare il campo codice a 6 cifre (auto-avanzamento, incolla supportato), «Reinvia il codice tra 30s» e «Usa un'altra email». Errori inline in 12px, stato di caricamento nel bottone. Dopo il login: se l'utente non ha organizzazione vai a /onboarding, altrimenti a /. Middleware che protegge tutte le rotte tranne /login. Niente password e niente social in v1. Accessibilità: label collegate, focus ring visibile, tutto navigabile da tastiera.
```

### P3. Onboarding guidato

```
Crea /onboarding in 4 passi dentro un pannello glass centrato, con indicatore di avanzamento minimale:
1) Azienda: ragione sociale, logo (upload su Storage), colore dei preventivi, email di risposta.
2) Listino: upload di Excel/CSV con mappatura assistita delle colonne (sku, nome, unità, prezzo, scaglioni). Mostra anteprima di 10 righe e segnala righe non valide.
3) Regole e condizioni: margine minimo, sconti per cliente o per volume, spese di spedizione, validità del preventivo, termini di pagamento, note legali.
4) Inoltro email: mostra l'indirizzo dedicato (slug@INBOUND_EMAIL_DOMAIN), le istruzioni di inoltro e un pulsante «Invia una richiesta di prova».
Al termine crea l'organizzazione, la membership owner e porta in home. Ogni passo si può salvare e riprendere.
```

### P4. Shell dell'app e Home

```
Crea il layout autenticato: sidebar 232px collassabile con effetto glass su --bg (logo, Home, Richieste, Preventivi, Pipeline, Clienti, Knowledge base, Impostazioni, e in basso utente e organizzazione).
HOME: saluto «Buongiorno, {nome}» in 28px con la seconda riga in --ink-3 («Ecco cosa succede oggi nel tuo reparto commerciale»). Sotto, una prompt box glass larga (placeholder «Chiedi al tuo commerciale…») con chip Richieste, Preventivi, Clienti, icona allegato e pulsante invio rotondo nero. Sotto ancora, 4 card cliccabili: Nuove richieste, Preventivi da approvare, Follow-up da inviare, Offerte aperte (€). Infine la lista «Da fare ora», ordinata per valore e urgenza, con azione primaria su ogni riga. Dati reali da Supabase, stati vuoti curati e skeleton di caricamento.
```

### P5. Knowledge base commerciale

```
Crea /knowledge con tre schede: Prodotti, Regole, Condizioni. Prodotti: tabella con ricerca, filtri, modifica inline, import/export CSV, storico prezzi. Regole: editor a moduli per le regole di pricing (tipo, parametri, priorità, attiva) con un simulatore «prova una riga» che mostra quale regola si applica. Condizioni: form per termini e note legali. Aggiungi la funzione «Importa preventivi passati» (PDF) che estrae con l'LLM righe e prezzi e propone di creare i prodotti mancanti, sempre con conferma manuale.
```

### P6. Inbox e ricezione richieste

```
Implementa tre ingressi che creano una request e una opportunity in stato Nuova: (a) webhook /api/inbound/email che riceve l'email (mittente, oggetto, testo, allegati) dal provider, valida la firma e la associa all'organizzazione dallo slug; (b) upload manuale di PDF, Excel, immagini; (c) modulo web pubblico /r/{slug} con campi liberi e allegati. Salva i file su Storage, crea o aggancia il cliente dal dominio email. Pagina /requests con elenco, filtri per stato e priorità, anteprima del messaggio originale a fianco dell'estrazione. Prevedi deduplicazione dei thread e rate limiting.
```

### P7. Comprensione della richiesta

```
Crea lib/ai/extract.ts: dato il contenuto di una request (testo, PDF, Excel, immagini) chiama l'LLM con output strutturato validato da uno schema Zod: customer {name, vat, contact}, items [{description, quantity, uom, dimensions, material, notes, requested_delivery}], global {deadline, budget, delivery_place}, missing_fields [], is_quote_request boolean, language. Poi abbina ogni articolo al catalogo con ricerca ibrida (testo più embedding) e restituisce per ogni riga il prodotto candidato, la confidenza 0-1 e le alternative. Regole: se un dato non è presente nel messaggio lo lasci null e lo elenchi in missing_fields, non lo indovini mai. Salva input e output in audit_log. Aggiungi test con 10 email di esempio in italiano, anche scritte male.
```

### P8. Motore prezzi deterministico

```
Crea lib/pricing/engine.ts come funzione pura, senza chiamate all'LLM, con importi in centesimi interi. Input: righe abbinate, cliente, listino, regole. Calcola in ordine: prezzo da price_entries (scaglione per quantità), sconti cliente e volume, supplementi, spedizione, margine rispetto al costo, IVA 22%, arrotondamenti. Output: righe con unit_price_cents, line_total_cents e source {price_entry_id, rule_ids}, totali, margine in punti base e un traffic_light:
- verde: tutte le righe abbinate con confidenza ≥ 0.9, quantità esplicite, prezzo trovato, margine sopra soglia;
- giallo: manca un dato risolvibile con una domanda (misura, variante, quantità), e genera la bozza della domanda al cliente;
- rosso: articolo non in catalogo, prezzo mancante, margine sotto soglia, o richiesta non pertinente.
Non produce mai un prezzo senza source. Scrivi almeno 40 test Vitest su scaglioni, sconti combinati, arrotondamenti, spedizione, margini al limite e casi di errore.
```

### P9. Schermata del preventivo

```
Crea /quotes/[id] a due colonne. Sinistra: il messaggio originale e i dati estratti, con ciò che manca evidenziato. Destra: il preventivo con righe modificabili, accanto a ogni riga un'icona fonte che apre un popover («Listino riga 14 · sconto cliente 5%»), totali, margine con avviso se sotto soglia, chip semaforo e, per il giallo, la domanda proposta al cliente con pulsante «Invia domanda». In alto: Approva e invia (primario), Salva bozza, Rifiuta. Ogni modifica ricalcola con il motore prezzi, mai con l'LLM, e registra la versione. Tasti rapidi: A per approvare, E per modificare.
```

### P10. PDF e invio email

```
Genera il PDF con @react-pdf/renderer usando logo, colore e dati dell'azienda, righe, totali, validità, condizioni e note legali, con impaginazione pulita in stile Fasterday. Crea il testo dell'email di accompagnamento con l'LLM (tono dell'azienda, breve, in italiano) modificabile prima dell'invio. Invia con Resend: mittente «Nome Azienda <preventivi@dominio-di-invio>» con Reply-To sull'indirizzo reale dell'azienda; le risposte rientrano nello stesso thread. Salva il messaggio, imposta lo stato Preventivo inviato e pianifica i follow-up. Prevedi un tracciamento di apertura opzionale e disattivabile.
```

### P11. Follow-up agent

```
Crea una cron (Supabase scheduled function o Vercel cron) ogni 15 minuti che per ogni preventivo inviato senza risposta crea un followup a 3 e 7 giorni (configurabili in settings). L'LLM prepara un messaggio breve e personalizzato in base a cliente, importo e storico, mai pressante. Il follow-up resta in stato pending finché il titolare lo approva; con autopilot attivo per un'organizzazione parte da solo, solo in orario lavorativo, dal lunedì al venerdì. Se arriva una risposta dal cliente il follow-up si annulla e l'opportunità passa a Negoziazione. Pagina /followups con approvazione multipla in un tocco e contatore «recuperato».
```

### P12. Pipeline e dashboard

```
Crea /pipeline in vista kanban (Nuova, In lavorazione, Preventivo inviato, Negoziazione, Vinta, Persa) con drag and drop, valore per colonna e badge «a rischio» per offerte ferme oltre 5 giorni. Crea /dashboard con: offerte aperte (€), tasso di accettazione, tempo medio di risposta, preventivi preparati da Fasterday, valore delle offerte recuperate dopo un follow-up, offerte sotto soglia di margine, e il motivo di perdita quando indicato. Grafici sobri con i token del design system, periodo selezionabile.
```

### P13. Il tuo commerciale (chat)

```
Collega la prompt box della home a un agente con tool in sola lettura sui dati dell'organizzazione: search_opportunities, get_quote, list_stale_quotes, customer_summary, pipeline_stats, e un tool draft_followup che crea bozze in stato pending. L'agente risponde in italiano, breve, cita sempre le opportunità con link, non inventa numeri (se un dato non c'è lo dice) e non invia mai email. Le risposte mostrano card cliccabili e pulsanti d'azione («Prepara i follow-up», «Apri preventivo»). Cronologia delle conversazioni salvata per utente.
```

### P14. Valutazione di precisione

```
Crea /admin/eval e uno script npm run eval che esegue l'intera pipeline (estrazione, abbinamento, prezzi, semaforo) su eval_cases, cioè 30-50 richieste reali con la risposta corretta scritta a mano. Calcola: accuratezza dei campi estratti, accuratezza dell'abbinamento al catalogo, prezzo esatto per riga, tasso di falsi verdi (preventivi verdi con errori) e percentuale di gialli e rossi gestiti correttamente. Soglie di rilascio: falsi verdi ≤ 1%, abbinamento ≥ 95%, prezzo esatto 100% sulle righe verdi. Il comando fallisce se le soglie non sono rispettate. Mostra il confronto tra versioni dei prompt.
```

### P15. Rifinitura e sicurezza

```
Passa in rassegna tutto il prodotto: stati vuoti, errori, caricamenti, responsive, accessibilità (contrasto, tastiera, aria-label). Verifica RLS con test che provano l'accesso tra organizzazioni diverse. Aggiungi rate limiting sulle API, validazione Zod in ingresso, log degli errori, pagina Impostazioni (membri, autopilot per categoria, retention dei dati, esportazione ed eliminazione dei dati di un cliente), pagine Privacy e Termini di base e un banner che indica la regione dei dati (UE). Controlla di non aver mai usato prezzi, sconti o margini generati dall'LLM.
```

## 6. Prima del lancio

- Verifica marchio e dominio di «Fasterday».
- Procurati la licenza del font Aeonik.
- Fai firmare ai clienti un accordo di trattamento dati (DPA) e controlla i termini del provider AI per l'uso dei dati dei clienti.
- Prova il sistema su 30-50 richieste reali del primo cliente prima di accendere qualsiasi invio automatico.

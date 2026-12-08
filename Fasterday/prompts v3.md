# Fasterday v3: prompt per Cursor (fork di Customermates)

## Prima di cominciare: la licenza decide tutto

Customermates è open-core. Il codice fuori dalla cartella `ee/` è sotto **AGPL-3.0-only**; i file in `ee/` sono sotto una licenza commerciale e non si usano in produzione senza accordo.

Cosa significa per Fasterday (non è un parere legale: fallo verificare da un avvocato):

- **Se parti dal loro codice e offri Fasterday come servizio online**, la AGPL ti obbliga a mettere a disposizione degli utenti il codice sorgente della versione modificata, sotto AGPL. Puoi comunque venderlo come servizio (è il modello di Customermates stesso), ma chiunque potrà copiare il codice.
- **Se vuoi un prodotto chiuso**, ti serve un accordo commerciale con Customermates, oppure non copi il loro codice e usi il loro prodotto solo come riferimento di esperienza d'uso (riscrittura da zero).
- **Non si usa nulla di `ee/`**: inbox unificata, sincronizzazione del calendario, SSO, whitelabel e fatturazione cloud sono funzioni commerciali.
- Nome, logo e marchio non vengono concessi dalla licenza: vanno rimossi.

**Questi prompt seguono il percorso "fork sotto AGPL".** F0 è sicuro in ogni caso (solo analisi, nessuna modifica). Non lanciare F1 e i successivi finché non hai scelto il percorso.

Contesto tecnico: Customermates usa Next.js 16, React 19, Tailwind 4, componenti Radix in stile shadcn, TanStack Table, dnd-kit, Tiptap, MobX, Prisma 7 con PostgreSQL, Better Auth, AI SDK con server MCP, react-grid-layout per le dashboard, next-intl per le lingue e Node 24. Fasterday v1 usa Supabase (Auth, RLS, Realtime). Non sono compatibili così come sono: in v3 Supabase resta al massimo come host Postgres, mentre autenticazione e multi-tenant seguono l'architettura di Customermates.

Prima di tutto apri un workspace Cursor con due cartelle: `fasterday-v1` (il codice attuale, sola lettura, serve come sorgente dei moduli da portare) e `fasterday-v3` (il nuovo fork).

Ordine: F0 → decisione sulla licenza → F1 → F2 → F3 → F4 → F5 → F6 → F7 → F8 → F9 → F10 → F11.

## F0. Clona e analizza (nessuna modifica)

```
Non scrivere codice del prodotto in questo passo. Clona https://github.com/customermates/customermates in ../customermates-upstream e trattalo come sola lettura. Produci AUDIT.md con:
1) Albero del repository e responsabilità di app, components, core, features, hooks, i18n, prisma, styles, workflows, scripts, tests ed ee.
2) Convenzioni architetturali: leggi i test di convenzioni (tests/conventions), ESLint, i file di configurazione e descrivi le regole (livelli, nomi, dove vive la logica, come si usano gli store MobX se presenti) così da rispettarle.
3) Inventario UI con percorsi dei file e dipendenze: layout e sidebar, tabelle (TanStack), kanban (dnd-kit), card e viste lista, drawer e dialog, command palette, editor di testo (Tiptap), dashboard a widget, chat o agente AI, form e campi personalizzati, notifiche, stati vuoti.
4) Schema Prisma: modelli, relazioni, come isola i dati di ogni azienda (multi-tenant), ruoli e permessi, campi personalizzati.
5) Autenticazione (Better Auth), API e OpenAPI, webhook, MCP e come l'agente AI accede ai dati con i permessi dell'utente.
6) Sistema di workflow, routine e job in background.
7) Cosa sta in ee/ e cosa dipende da ee/ (da NON usare), con l'elenco dei file di licenza e attribuzione da conservare.
8) Lingue presenti in i18n e come si aggiunge l'italiano.
9) Requisiti di build (memoria, Node, webpack) e impatto sul deploy su Vercel.
10) Mappa Customermates → Fasterday: contatti, organizzazioni, trattative, servizi, attività confrontati con persone, clienti, trattative, prodotti e listini, follow-up; quali moduli di Fasterday v1 portare, quali sostituire, rischi e stima dello sforzo per fase.
Fermati e mostrami AUDIT.md.
```

## F1. Fork, pulizia e conformità

```
Dopo la mia approvazione di AUDIT.md e della scelta di licenza AGPL: crea la cartella fasterday-v3 come fork del repository con remote 'upstream' per poter integrare gli aggiornamenti. Rimuovi ee/ e ogni codice che lo importa (fatturazione cloud, inbox unificata, SSO, whitelabel, funzioni solo cloud) e fai in modo che l'app compili senza. Conserva LICENSE e tutte le attribuzioni; crea NOTICE.md con 'Basato su Customermates' e l'elenco delle modifiche principali; aggiungi nell'app (footer e pagina Informazioni) un link al codice sorgente del nostro repository pubblico, come richiede la AGPL per i servizi in rete. Configura PostgreSQL (database ospitato su Supabase usato solo come Postgres, con Prisma e pooler), Better Auth con codice email, Google e Microsoft, e Resend per le sole email di sistema. Fai partire dev e build, correggi tutto finché passano lint, typecheck e test. Documenta i comandi nel README. Valuta la memoria necessaria alla build (lo script di build alza il limite di heap) e verifica se il piano Vercel la regge; altrimenti prepara il deploy con Docker.
```

## F2. Rebrand, design system e italiano

```
Rebrand completo in Fasterday: nome, logo, favicon, metadati, email transazionali (react-email), pagine di autenticazione e legali. Rimuovi nome, logo, link e testi di Customermates da interfaccia, email e documentazione utente (restano solo le attribuzioni di licenza in NOTICE.md e nella pagina Informazioni).
Design system: sostituisci i token di stile con --bg #EDE8E4, --surface #FAFAF9, --ink #141413 e derivati (testo secondario al 62%, placeholder al 38%, linee all'8%). Effetto glass opaco su sidebar, drawer, popover, command palette e barre flottanti (sfondo bianco al 72%, backdrop-blur 28px, bordo bianco al 65%, ombra morbida). Font Aeonik (file con licenza in public/fonts, fallback Inter), scala 12/13/15/20 px, pesi 400 e 500, radius 12/20/pillola, icone Lucide 1.5 a 16px, nessun gradiente colorato. Per ora disattiva il tema scuro. Aggiorna tutti i componenti condivisi (bottoni, input, tabelle, kanban, card, badge, dialog, tabs, tooltip, toast) in modo che l'intera app cambi pelle senza toccare le singole pagine.
Pagina di login: layout a due colonne come specificato in P2 del piano v1 (pannello a sinistra con wordmark, email e codice a 6 cifre, immagine a destra).
Italiano: aggiungi la lingua it come predefinita con next-intl, traduci tutte le stringhe con tono sobrio e il 'tu', formati it-IT (EUR, date, numeri). Esegui l'audit delle traduzioni finché non manca nulla.
```

## F3. Modello dati di Fasterday dentro Prisma

```
Estendi lo schema Prisma seguendo le convenzioni e il modello multi-tenant di Customermates (stessa chiave di isolamento, stessi ruoli e permessi). Aggiungi i modelli del dominio Fasterday portandoli da fasterday-v1: Product e PriceEntry (listini con scaglioni e versioni), PricingRule, CommercialTerms, Request (con sorgente email, upload o manuale), Quote, QuoteLine con source e confidence, QuoteOption (livelli Base, Consigliata, Premium), EmailDraft, MailAccount con token cifrati, MailMessage, Sequence, SequenceStep, FollowUp, CorrectionEvent, PublicQuoteLink con eventi di apertura, ChatThread e ChatMessage con blocchi JSON. Collega i nuovi modelli a quelli esistenti: Request → Organization (cliente) e Deal (trattativa), Quote → Deal, FollowUp → Task. Se un modello esistente (servizi, campi personalizzati) copre già un bisogno, riusalo invece di duplicarlo e scrivi la decisione in AUDIT.md. Migrazioni, indici su ogni colonna di filtro, seed con un'azienda demo italiana (serramenti) e 40 prodotti. Test di isolamento tra aziende.
```

## F4. Porta il motore di Fasterday

```
Porta da fasterday-v1 nel nuovo progetto, nella struttura e con le convenzioni di Customermates (cartella delle feature, livelli, test): motore prezzi deterministico (importi in centesimi, fonti per riga, semaforo verde/giallo/rosso, margine), pipeline di estrazione e abbinamento al catalogo, classificazione delle risposte dei clienti, valutazione di precisione (set di test e soglie). Sostituisci ogni uso di Supabase con Prisma e ogni job con il sistema di workflow o routine presente nel repository; l'estrazione e l'invio non girano mai dentro la richiesta dell'utente. Configura i modelli per compito (MODEL_AGENT, MODEL_EXTRACT, MODEL_CLASSIFY, MODEL_WRITE) con AI SDK, streaming e prompt caching. Porta anche tutti i test e verifica che passino invariati.
```

## F5. CRM → reparto commerciale (trattative, clienti, follow-up)

```
Rimappa il CRM di Customermates sul linguaggio e sui flussi di una PMI italiana, riusando le sue viste (lista, card, kanban), i campi personalizzati, il filtro e il raggruppamento:
- Organizzazioni → Clienti, con il Radar clienti (stato di salute, segmenti Da riattivare, A rischio, Top, In crescita; scheda 360 con timeline e briefing 'Prima di rispondere').
- Contatti → Referenti del cliente.
- Trattative con le fasi Nuova, In lavorazione, Preventivo inviato, Negoziazione, Vinta, Persa, e spostamento automatico con badge 'Spostata da Fasterday', motivo, fonte e Annulla (regole di P20: classificazione delle risposte con soglia di confidenza 0,85).
- Attività → Follow-up, collegati alle sequenze.
Nella scheda trattativa aggiungi le schede Richiesta, Preventivi, Conversazione, Cronologia. Aggiungi in cima all'elenco delle trattative il pannello 'Il tuo reparto' con lo stato di ogni ruolo (Receptionist, Estimatore, Account) e il livello di autonomia (Suggerisce, Prepara, Autopilot). Mantieni i permessi per ruolo esistenti.
```

## F6. Preventivi: editor, composer, pagina pubblica, tre livelli

```
Integra nella scheda trattativa i moduli di preventivo portati da fasterday-v1, ricostruiti con i componenti e i pattern del nuovo progetto:
1) Editor a tre aree (livelli a sinistra, tela A4 al centro, proprietà e barra 'Chiedi a Fasterday' a destra), modifica diretta con Tiptap, trascinamento con dnd-kit, annulla e ripristina, versioni, template. Le righe di prezzo passano sempre dal motore prezzi con slider dello sconto e margine in tempo reale. Lo stesso modello di documento produce tela e PDF; test visivo di confronto.
2) Composer dell'email nello stile della bozza di Gmail: A/Cc/Bcc a chip, oggetto, testo, PDF allegato, 'Aiutami a scrivere', Invia con menu (invia ora, pianifica, salva come bozza nella casella).
3) Preventivi a tre livelli (Base, Consigliata, Premium) generati solo da alternative reali del catalogo.
4) Pagina pubblica /q/[token] con Accetta e Chiedi una modifica, tracciamento sobrio delle aperture e notifiche in tempo reale; l'accettazione sposta la trattativa in Vinta e crea la bozza di conferma d'ordine.
Test sul motore, sui permessi e sul token pubblico.
```

## F7. Posta, richieste e Uscita (senza inbox cloud)

```
L'inbox unificata del progetto originale è una funzione commerciale e non la usiamo: costruiamo la nostra integrazione con la casella del cliente. Implementa MailConnector con Microsoft Graph, Gmail e IMAP/SMTP, più un connettore finto per i test. Sincronizzazione con cursore ogni 2 minuti in un job; classificazione delle email in entrata (richiesta di preventivo o altro) e creazione di Request e Deal solo per i messaggi rilevanti; invio dentro lo stesso thread dalla casella dell'utente; rilevamento delle risposte che ferma i follow-up e sposta la trattativa. Token cifrati, permessi minimi spiegati in italiano, Scollega con cancellazione dei dati.
Richieste: pulsante 'Aggiungi richiesta' in alto a destra con 'Carica file' (PDF, Excel, Word, immagini, .eml, drag and drop multiplo, elaborazione in background) e 'Compila a mano' con dettatura per richieste ricevute al telefono.
Uscita: sezione con Sequenze, Coda, Risposte, Statistiche per i follow-up (passi con attesa, variabili, personalizzazione AI, orari, limite giornaliero per casella, stop alla risposta, piè di pagina 'Rispondi STOP'), basata sul sistema di workflow del progetto. Usa le viste a tabella e i pannelli laterali già esistenti.
```

## F8. Agente e chat identica a Claude

```
Parti dall'agente e dall'integrazione MCP già presenti nel progetto (strumenti con i permessi dell'utente) e portali al livello di P17 e P18 del piano v1: registro dei tool in lettura e in azione su tutte le entità (clienti, trattative, richieste, preventivi, listini, regole, sequenze), contesto della pagina corrente e dell'elemento selezionato, azioni con anteprima prima e dopo e Annulla, mai invio di email senza composer, mai numeri inventati. Chat in home identica a Claude: Invio invia, la barra scende in basso con transizione fluida, streaming, Stop e Rigenera, icona cronologia sempre visibile in alto a destra con ricerca e rinomina, risposte con blocchi visivi (tabella di avanzamento, barra a fasi, card preventivo, grafici, timeline, azioni, suggerimenti) i cui dati arrivano solo dai tool. Test con 30 richieste in italiano verificate sul database.
```

## F9. Memoria aziendale

```
Costruisci la sezione 'Memoria aziendale' riusando tabelle, campi personalizzati e pannelli del progetto: Listini con import da qualsiasi formato (Excel, CSV, PDF, Word, immagini, JSON) e mappatore integrato a schermo intero (anteprima dei dati a sinistra, campi Fasterday a destra, abbinamento automatico con confidenza, trasformazioni per colonna, anteprima 'Cosa cambia', modelli di mappatura salvati per fornitore, versioni con ripristino); Regole e Condizioni modificabili in ogni momento con cronologia, impatto sui preventivi aperti e modifica a parole; Stile e tono. Aggiungi l'onboarding 'Impara dal tuo passato' (12 mesi di preventivi inviati → proposte di listino, regole, tono e clienti, accettate voce per voce) e l'apprendimento dalle correzioni (proposte di regola dopo 3 modifiche uguali, mai applicate senza conferma).
```

## F10. Dashboard e briefing

```
Riusa il sistema di dashboard a widget (griglia ridimensionabile e grafici) del progetto per i KPI di Fasterday: offerte aperte (€), tasso di accettazione, tempo medio di risposta, preventivi preparati, valore recuperato dai follow-up, offerte sotto soglia di margine, motivi di perdita. Aggiungi il briefing del mattino (in home e per email) e il report settimanale 'ore risparmiate, offerte recuperate, importo aperto' per il titolare.
```

## F11. Qualità, prestazioni e lancio

```
Esegui un passaggio di qualità su tutto: lint senza avvisi, typecheck, test di convenzioni, test di isolamento tra aziende, test end-to-end delle 5 funzioni chiave (richiesta → preventivo → invio → risposta → trattativa Vinta). Prestazioni: report con TTFB, LCP, durata delle query e dimensione del JS per pagina su build di produzione, regione del server vicina al database, indici, nessun N+1, lavoro AI sempre in background; obiettivi navigazione sotto 200 ms, query p95 sotto 300 ms, primo token della chat sotto 1,5 s. Sicurezza e privacy: cifratura dei token, rate limiting, audit log, pagine Privacy e Termini, cancellazione dati, regione UE. Conformità AGPL: link al sorgente, NOTICE.md aggiornato, nessun file di ee/ presente. Prepara il Dockerfile e le istruzioni di deploy.
```

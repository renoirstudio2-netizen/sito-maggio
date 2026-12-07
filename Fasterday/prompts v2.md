# Fasterday v1.1: prompt per Cursor (P16-P28)

Valgono sempre il design system salvato in `.cursor/rules/design.mdc` e le regole di progetto del piano principale: l'LLM non calcola mai un prezzo, ogni riga ha la sua fonte, multi-tenant con RLS, `audit_log` su ogni azione rilevante, UI in italiano e nessuna email senza approvazione.

Ordine di lancio: **P16 (velocità) prima di tutto**, poi P17-P18 (intelligenza e chat), poi P19-P21, P23, P22, P24 e infine P26, P25, P27, P28.

## Diagnosi prima della cura

Non vedo il codice, quindi questi sono i sospetti più comuni, in ordine di probabilità:

1. Le funzioni Vercel sono in una regione diversa da Supabase: ogni query paga un viaggio intercontinentale, moltiplicato per le query in sequenza.
2. Il middleware o ogni pagina interrogano il server di autenticazione a ogni navigazione.
3. Query in sequenza, N+1, indici mancanti, policy RLS che rivalutano `auth.uid()` riga per riga.
4. Il modello viene chiamato dentro la richiesta della pagina invece che in background.
5. Bundle pesanti (grafici, PDF, editor) caricati in ogni pagina, o test fatti con `next dev` invece che su build di produzione.
6. **Il modello.** Un modello piccolo o gratuito come Nemotron è lento e debole con l'italiano e con i tool, e dà esattamente la sensazione di AI stupida. Fai un confronto sul tuo set di test: un modello forte per agente ed estrazione (ad esempio Claude Sonnet) e uno piccolo e veloce per classificare le mail (ad esempio Claude Haiku). Il consiglio viene da Claude, quindi misuralo sui tuoi casi.

## P16. Prestazioni (misura, poi correggi)

```
Prima di cambiare codice, misura. 1) Aggiungi strumentazione: durata di ogni server action, route handler e query (log e header Server-Timing) e uno script npm run perf che apre le 8 pagine principali su build di produzione (next build e start) e produce una tabella con TTFB, LCP, numero e durata delle query, dimensione del JS per pagina. Mostrami il report prima di procedere.
2) Poi correggi in quest'ordine: (a) regione delle funzioni Vercel (vercel.json regions) uguale a quella del database Supabase UE e connessioni tramite pooler; (b) auth: nel middleware verifica il token in locale (getClaims) invece di chiamare il server di autenticazione a ogni richiesta, ed escludi asset e prefetch; (c) database: indici su organization_id e su ogni colonna di filtro e ordinamento, policy RLS con (select auth.uid()) e una funzione helper stabile per l'appartenenza all'organizzazione, una vista o RPC per ogni dashboard al posto di molte query, nessun N+1, paginazione con cursore; (d) caricamento: Promise.all per le query indipendenti, Suspense e streaming con skeleton, loading.tsx su ogni rotta, prefetch dei link, cache con tag e revalidateTag; (e) client: dynamic import per grafici, editor, PDF e framer-motion, icone importate una per una, bundle analyzer, liste lunghe virtualizzate; (f) tutto il lavoro AI (estrazione, scansione file, sincronizzazione posta, follow-up) esce dalla richiesta dell'utente: coda di job con stato e progresso in tempo reale via Supabase Realtime e aggiornamenti ottimistici in UI; (g) modelli configurabili per compito (MODEL_AGENT, MODEL_EXTRACT, MODEL_CLASSIFY, MODEL_WRITE), streaming ovunque, prompt caching sui prompt di sistema lunghi, timeout e retry.
Obiettivi: navigazione percepita sotto 200 ms, query p95 sotto 300 ms, primo token della chat sotto 1,5 s, meno di 250 KB di JS iniziale per pagina. Aggiungi un test di regressione che fallisce se un obiettivo peggiora.
```

## P17. Un'AI che conosce il software e fa azioni

```
Rendi l'AI davvero utile: deve conoscere il software, leggere tutti i dati e fare azioni.
1) Registro dei tool in lib/agent/tools.ts, ognuno con schema Zod, descrizione in italiano e livello di rischio. LETTURA: search_opportunities, get_quote, list_requests, customer_360, pipeline_stats, list_followups, search_price_list, get_rules, get_mail_thread, get_activity_log, describe_app (struttura e funzioni del software). AZIONE: update_opportunity_stage, update_quote_line, apply_discount, update_price_entry, create_rule e update_rule, create_followup_sequence, pause_sequence, create_request, link_customer, draft_email, regenerate_quote.
2) Contesto: ogni messaggio include pagina corrente, entità selezionata e filtri attivi, così 'aggiornami questo' sa a cosa si riferisce.
3) Azioni con il pattern proponi, conferma, esegui: una card 'Sto per fare questo' con il prima e il dopo (prezzo 120 → 126, sconto 5% → 4%, margine 31% → 29%). A rischio basso esegue subito con Annulla per 10 secondi, a rischio alto chiede conferma. Nessuna email parte senza composer. Tutto passa dalle stesse funzioni dell'interfaccia (motore prezzi, permessi, audit_log), mai SQL libero.
4) Prompt di sistema in italiano con ruolo, glossario del settore, regole di precisione (mai numeri inventati, cita la fonte, se manca un dato lo dice e chiede), stile breve e diretto, e memoria aziendale dell'organizzazione (tono, regole, clienti chiave).
5) Ciclo con più chiamate di tool, fino a 8 passi, con messaggi di stato ('Controllo le offerte ferme…').
6) Test con 30 richieste in linguaggio naturale ('aggiorna il prezzo delle viti M8 a 0,12', 'sposta Rossi in negoziazione', 'cosa è fermo da 5 giorni?') e verifica del risultato nel database.
```

## P18. Chat identica a Claude

```
Rifai la chat della home identica all'esperienza di Claude.
1) HOME: saluto e prompt box centrati. Invio invia il messaggio (niente a capo), Shift+Invio va a capo; ignora Invio durante la composizione IME.
2) Al primo invio la rotta passa a /chat/[id] con transizione fluida: la barra del messaggio scende in basso (layout animation di 200 ms), il saluto sparisce, il messaggio dell'utente compare subito e la risposta arriva in streaming. Nelle chat la barra è fissa in basso, larghezza massima 720px, si ridimensiona fino a 8 righe, con pulsante Stop durante la generazione e Rigenera sull'ultima risposta.
3) Scroll automatico che si ferma se l'utente scorre verso l'alto, e pulsante 'Vai in fondo'.
4) Icona cronologia in alto a destra, sempre visibile sia in home sia dentro una chat, accanto a 'Nuova chat': apre un pannello glass laterale con ricerca, gruppi Oggi/Ieri/Ultimi 7 giorni, titolo generato dall'LLM, rinomina, elimina, fissa in alto. Scorciatoia Cmd+K per cercare.
5) Risposte con blocchi visivi: stage_progress (barra a fasi con numero e € per fase), pipeline_table (cliente, importo, fase, giorni fermo, prossima azione, semaforo, ordinabile), quote_card con azioni, stat_cards, grafici, timeline, action_list, draft_preview, suggestions (chip). I dati vengono sempre dai tool, mai scritti dal modello.
6) Persistenza di messaggi e blocchi in JSON per utente.
7) Streaming con useChat (AI SDK), aggiornamento ottimistico, nessun re-render dell'intera lista a ogni token.
```

## P19. Richieste: carica file e compila a mano

```
Nella pagina Richieste aggiungi in alto a destra il pulsante primario 'Aggiungi richiesta' con menu 'Carica file' e 'Compila a mano'.
CARICA FILE: finestra drag and drop per più file insieme (PDF, Excel, Word, immagini, testo, .eml e .msg) con avanzamento per file. Ogni file diventa una richiesta come se fosse arrivata per email (source: upload): job in background, estrazione e abbinamento (P7), preventivo in bozza (P8). In elenco compare subito una riga 'In lettura…' che si completa da sola in tempo reale. File illeggibili o non pertinenti vengono segnalati con il motivo.
COMPILA A MANO (richiesta ricevuta al telefono o di persona): pannello laterale con cliente (ricerca o creazione al volo), canale (telefono, di persona, altro), un campo libero 'Scrivi o detta quello che ha chiesto' con dettatura in italiano (Web Speech API dove supportata) e pulsante 'Compila per me' che trasforma il testo in righe strutturate (articolo, quantità, misure, consegna) con anteprima modificabile e righe aggiungibili a mano con ricerca nel catalogo. Salva come richiesta e avvia il preventivo.
Entrambi i percorsi usano la stessa pipeline e lo stesso audit_log. Test con 5 file misti e 5 testi dettati in modo disordinato.
```

## P20. Trattative che si muovono da sole

```
Fai muovere le trattative da sole. Un servizio ascolta gli eventi (richiesta ricevuta, preventivo creato e inviato, risposta del cliente, apertura del link, scadenza) e aggiorna lo stato.
Regole: richiesta ricevuta → Nuova; preventivo in bozza → In lavorazione; preventivo inviato dal connettore → Preventivo inviato. Per ogni risposta del cliente classifica con l'LLM in {accetta, chiede modifiche, chiede sconto, chiede informazioni, rifiuta, fuori tema} con confidenza e frase che la motiva: chiede modifiche, sconto o informazioni → Negoziazione; accetta con confidenza ≥ 0,85 → Vinta e prepara la bozza di conferma d'ordine; rifiuta con confidenza ≥ 0,85 → Persa e chiede il motivo; validità scaduta → suggerisci Persa o rinnovo. Il silenzio oltre N giorni non cambia fase ma imposta il flag 'Ferma' e crea il follow-up.
Ogni spostamento automatico mostra nel kanban il badge 'Spostata da Fasterday' con motivo, fonte (messaggio o evento) e pulsante Annulla. Sotto la soglia di confidenza la mossa è un chip 'Confermi?' e non viene eseguita. In Impostazioni: interruttore per fase (suggerisci o automatico) e soglie. Tutto in audit_log e nella timeline. Test su 40 risposte reali in italiano, incluse quelle ambigue ('ci sentiamo', 'va bene ma…').
```

## P21. Memoria aziendale: listini in qualsiasi formato e regole modificabili

```
Rinomina Knowledge base in 'Memoria aziendale' con le schede Listini, Regole, Condizioni, Stile e tono.
LISTINI IN QUALSIASI FORMATO: upload di Excel, CSV, PDF, Word, immagini e JSON, anche con più fogli. Pipeline in background: l'LLM individua intestazioni, tabelle, unità, valuta, IVA inclusa o esclusa, varianti e scaglioni e propone una mappatura.
MAPPATORE a schermo intero: a sinistra l'anteprima dei dati originali (tabella virtualizzata), a destra i campi di Fasterday (sku, nome, descrizione, unità, prezzo, costo, scaglioni, varianti, attributi, fornitore, validità). Ogni colonna è abbinata in automatico con indicatore di confidenza e si cambia con trascinamento o menu. Trasformazioni per colonna: dividi, unisci, estrai con regex, moltiplica o sposta il decimale, valori predefiniti, rimozione di righe di intestazione o totali. Anteprima del risultato con righe in errore evidenziate e correggibili, e simulazione 'Cosa cambia': nuovi, aggiornati, invariati, scartati, con la differenza di prezzo. Il modello di mappatura si salva per fornitore e si applica da solo al prossimo import. Ogni import crea una versione del listino con ripristino.
REGOLE E CONDIZIONI SEMPRE MODIFICABILI: modifica, duplica, disattiva, elimina; cronologia versioni con ripristino; prima di salvare mostra l'impatto ('questa modifica cambia 6 preventivi aperti per +340 €'). Modifica a parole: 'sconto 5% a Rossi Srl sopra i 100 pezzi' diventa una regola strutturata in anteprima da confermare. Tutto accessibile anche all'agente (P17).
```

## P22. Uscita: follow-up in stile Instantly

```
Aggiungi la sezione 'Uscita' per gestire i follow-up come in Instantly, pensata per clienti che hanno già ricevuto un preventivo (non per invii a freddo). Schede: SEQUENZE, CODA, RISPOSTE, STATISTICHE.
SEQUENZE: elenco con nome, passi, preventivi iscritti, tasso di risposta, importo recuperato, stato; editor verticale a passi (messaggio, attesa di N giorni, condizione). Ogni passo ha testo con variabili ({{cliente}}, {{importo}}, {{numero_preventivo}}), opzione 'Personalizza con AI' in base a cliente e storico e anteprima su un preventivo reale. Regole: iscrizione automatica all'invio del preventivo, stop alla risposta, stop se la trattativa è Vinta o Persa, pausa manuale. Orari: giorni e fasce di invio, fuso Europe/Rome, limite giornaliero per casella collegata, intervalli casuali tra un invio e l'altro.
CODA: tutti i messaggi programmati con data, destinatario, passo e stato; azioni di gruppo (approva, modifica, rimanda, annulla); ogni sequenza può essere 'da approvare' o 'automatica'. RISPOSTE: risposte classificate (interessato, chiede modifica, non ora, rifiuta, fuori ufficio) con azione suggerita. STATISTICHE: invii, risposte, ricavi recuperati, passo migliore.
L'invio usa il connettore della casella dell'utente e rispetta i limiti del provider; il piè di pagina dice 'Rispondi STOP per non ricevere altri messaggi' e la richiesta viene rispettata. I rimbalzi mettono l'indirizzo in soppressione. Test su calcolo degli orari, limiti, stop alla risposta e fuso orario.
```

## P23. Editor dei preventivi stile Figma e Claude Design

```
Costruisci un editor di preventivi: l'AI genera, io rifinisco.
SINISTRA: livelli del documento (intestazione, cliente, righe, condizioni, note, firma), trascinabili e nascondibili, e libreria dei blocchi da aggiungere (testo, tabella righe, immagine, opzioni, condizioni, firma, separatore).
CENTRO: tela con pagina A4 in anteprima reale, zoom, modifica diretta con clic sul testo (Tiptap), trascinamento di righe e sezioni (dnd-kit), guide di allineamento leggere, selezione con contorno e maniglie.
DESTRA: pannello proprietà dell'elemento selezionato (testo, colori del brand, margini, visibilità) e in basso la barra 'Chiedi a Fasterday' che agisce sull'elemento selezionato ('più breve', 'aggiungi garanzia 24 mesi', 'traduci in inglese') o sull'intero documento ('togli le maniglie, consegna in 15 giorni, sconto 3%'), mostrando prima la differenza da accettare.
Le righe di prezzo passano sempre dal motore prezzi: cambiare quantità o sconto ricalcola totali e margine in tempo reale con avviso sotto soglia, e uno slider dello sconto mostra il margine live; un prezzo forzato a mano richiede un motivo e viene segnalato. Annulla e ripristina illimitati (Cmd+Z), salvataggio automatico, versioni con confronto, template salvabili. Il documento è un modello JSON a blocchi reso in HTML per la tela e in PDF con lo stesso modello; aggiungi un test visivo che confronta tela e PDF. Nessun lag con 100 righe.
```

## P24. Clienti: il Radar clienti

```
Costruisci la sezione Clienti come 'Radar clienti', ricostruita da sola dalla posta e dai preventivi, senza inserimento manuale.
ELENCO: azienda, contatti, ultimo contatto, offerte aperte (€), valore storico, tasso di accettazione, sconto medio, tempo medio di risposta e stato di salute (Attivo, Si sta raffreddando, Dormiente, A rischio dopo preventivo), con filtri e viste salvate. In alto i SEGMENTI cliccabili: Da riattivare, A rischio, Top clienti, In crescita.
SCHEDA CLIENTE 360: timeline unica di email, preventivi, trattative e note; preferenze apprese (prodotti ricorrenti, quantità tipiche, sconto abituale, condizioni di pagamento, referenti, tono preferito); grafico degli acquisti; blocco 'Prima di rispondere' con tre righe di briefing AI (cosa è successo, cosa chiede, cosa conviene fare); azioni Nuova richiesta, Prepara riattivazione (bozza personalizzata nel composer o iscrizione a una sequenza di P22), Unisci duplicati, Note.
Deduplica automatica per dominio e partita IVA con proposta di unione da confermare. Ogni dato mostra la fonte. Test su un dataset con duplicati e nomi scritti in modi diversi.
```

## P25. Preventivi a tre livelli

```
Aggiungi i preventivi a tre livelli. Dalla richiesta il sistema genera, quando il catalogo lo permette, tre varianti dello stesso preventivo: Base (soddisfa la richiesta al prezzo più basso), Consigliata (miglior rapporto qualità e prezzo) e Premium (alternative superiori e complementari), usando alternative e compatibilità del catalogo e le regole di prezzo, mai prezzi inventati. Nell'editor si attivano o disattivano le opzioni, si modificano i contenuti e si sceglie quale evidenziare. Il PDF e la pagina pubblica le mostrano affiancate con le differenze evidenziate e un 'perché questa' di una riga. Il margine è visibile solo al titolare, con avviso per ogni livello. Se non esistono alternative valide non genera nulla: nessuna opzione riempitiva. Test su 20 richieste.
```

## P26. Preventivo vivo

```
Crea la pagina pubblica del preventivo /q/[token] (token lungo e non indovinabile, scadenza pari alla validità). Il PDF e l'email contengono il link. La pagina, nello stile Fasterday con il marchio dell'azienda, mostra il preventivo (o le opzioni a tre livelli), i pulsanti 'Accetta' (con scelta dell'opzione e nome di chi conferma) e 'Chiedi una modifica' (campo libero) e il download del PDF.
Tracciamento sobrio: aperture, tempo di lettura, opzione guardata, senza cookie di terze parti e con nota informativa. Eventi in tempo reale: il titolare vede 'Rossi ha aperto il preventivo 3 volte, l'ultima 10 minuti fa' in timeline e nella scheda cliente, con notifica quando serve un intervento. Accettazione: l'opportunità passa a Vinta, si crea la bozza di conferma d'ordine e il titolare riceve la notifica. Richiesta di modifica: passa a Negoziazione con il testo in evidenza. Il link si può disattivare. Rate limiting, nessun dato interno (costi, margini) nella risposta pubblica, test di sicurezza sul token.
```

## P27. Impara dal tuo passato

```
Aggiungi l'onboarding 'Impara dal tuo passato'. Dopo il collegamento della casella, un job in background analizza gli ultimi 12 mesi di email inviate che contengono preventivi, con avanzamento e anteprima in tempo reale, e propone: (1) un listino ricostruito dai prezzi usati davvero, da confermare nel mappatore; (2) regole ricorrenti (sconti per cliente, scaglioni, condizioni di pagamento, tempi di consegna, spedizione); (3) stile e tono di voce (formule di apertura e chiusura, lunghezza, registro), salvati in Memoria aziendale > Stile e tono e usati in tutte le bozze; (4) clienti e storico per popolare Clienti.
Tutto arriva come proposta con le fonti (messaggio e data) e si accetta voce per voce: niente viene applicato in automatico. Salva solo i messaggi rilevanti e i dati estratti, non la casella intera, e permetti di cancellare tutto ciò che è stato importato. Al termine un riepilogo 'Ho imparato questo da 214 preventivi'.
```

## P28. Impara dalle correzioni

```
Registra ogni correzione dell'utente a bozze e preventivi (testo dell'email, prezzi, condizioni, righe, destinatari) come evento con il prima e il dopo. Un job periodico cerca schemi ripetuti (stessa modifica almeno 3 volte, per cliente, per prodotto o in generale) e propone una regola o una preferenza di stile con gli esempi ('Per Rossi Srl cambi spesso la consegna da 30 a 20 giorni: la imposto come regola?'). Le proposte compaiono in Memoria aziendale e nella chat, si accettano, modificano o rifiutano, e una proposta rifiutata non torna prima di 30 giorni. Ogni regola nata così riporta le correzioni che l'hanno generata e si disattiva in un clic. Nessuna modifica viene applicata senza conferma. Test con correzioni simulate.
```

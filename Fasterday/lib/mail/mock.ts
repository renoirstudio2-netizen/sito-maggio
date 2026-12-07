import type { BozzaEmail, EsitoConnessione, EsitoLettura, MailConnector, MessaggioEmail } from './connector'
import { PERMESSI } from './connector'

/**
 * Casella finta per test e sviluppo: 20 email in italiano, richieste vere
 * mescolate a newsletter, notifiche e messaggi interni. Il cursore è l'indice
 * dell'ultimo messaggio letto: due chiamate consecutive non duplicano nulla.
 */
const DATI: Array<[string, string, string, string, string, number]> = [
  ['ufficio@rossicostruzioni.it', 'Rossi Costruzioni', 't-rossi', 'Preventivo finestre villetta Vercelli', 'Buongiorno, per una villetta a Vercelli ci servono 12 m² di finestre PVC bianche, 3 portefinestre antracite e 2 porte interne. Consegna entro marzo. Riuscite a farci un preventivo?', 1],
  ['newsletter@edilportale.it', 'Edilportale', 't-news', 'Le novità del settore serramenti', 'Bonus casa, nuovi profili e fiere: leggi la newsletter sul sito.', 1],
  ['info@bianchiserramenti.it', 'Bianchi Serramenti', 't-bianchi', 'Listino prezzi aggiornato 2027', 'In allegato il listino aggiornato dei profili, restiamo a disposizione.', 1],
  ['segreteria@istitutoleonardo.it', 'Istituto Leonardo', 't-aula', 'Preventivo serramenti aula magna', 'Dobbiamo sostituire 6 finestre dell aula magna, circa 18 m². Servono anche le zanzariere plissettate. Preventivo con IVA indicata.', 2],
  ['noreply@fattureincloud.it', 'Fatture in Cloud', 't-notifica', 'La tua fattura è stata consegnata', 'Notifica automatica: la fattura 128/2026 è stata consegnata al SDI.', 2],
  ['architetto.verdi@studioverdi.it', 'Studio Verdi', 't-verdi', 'Ristrutturazione via Mazzini: serramenti', 'Per un appartamento in via Mazzini servono 8 finestre legno-alluminio e 2 portefinestre. Preventivo entro fine mese.', 2],
  ['francesca@serramentivalsesia.it', 'Francesca', 't-interna', 'Riunione commerciale lunedì', 'Ciao Mario, spostiamo la riunione a lunedì alle 9?', 2],
  ['g.conti@gmail.com', 'Giuseppe Conti', 't-conti', 'Finestre per casa mia', 'Avrei bisogno di un preventivo per 4 finestre PVC bianche e una porta d ingresso blindata. Abito a Borgosesia.', 3],
  ['promo@ferramentaonline.it', 'Ferramenta Online', 't-promo', '-30% su tutti i maniglioni', 'Offerta valida fino a domenica, approfitta dello sconto.', 3],
  ['direzione@hotelmonterosa.it', 'Hotel Monterosa', 't-albergo', 'Sostituzione serramenti 14 camere', 'Siamo un hotel a Champoluc: 14 camere, circa 60 m² di finestre in alluminio taglio termico. Preventivo dettagliato e tempi.', 3],
  ['avvisi@bancavalsesia.it', 'Banca Valsesia', 't-banca', 'Estratto conto disponibile', 'Il suo estratto conto è disponibile nell area riservata.', 3],
  ['m.galloro@libero.it', 'Marco Galloro', 't-galloro', 'Zanzariere', 'Mi servirebbero 5 zanzariere plissettate per il piano terra. Prezzo?', 4],
  ['ufficiotecnico@comune.borgosesia.vc.it', 'Comune di Borgosesia', 't-comune', 'Manutenzione serramenti scuola primaria', 'Preventivo per 10 finestre e 3 portefinestre della scuola primaria. Sopralluogo da concordare.', 4],
  ['info@seo-boost.xyz', 'SEO Boost', 't-spam', 'Vuoi più clienti? Triplica le visite', 'Siamo un agenzia di marketing, possiamo portarti in prima pagina.', 4],
  ['neri.immobiliare@pec.it', 'Neri Immobiliare', 't-neri', 'Due appartamenti: serramenti e porte', 'Per due appartamenti servono 12 finestre bianche, 4 portefinestre e 6 porte interne. Preventivo entro la prossima settimana.', 5],
  ['no-reply@supabase.io', 'Supabase', 't-sistema', 'Backup settimanale completato', 'Il backup del database è stato completato correttamente.', 5],
  ['ordini@alluminiosud.it', 'Alluminio Sud', 't-fornitore', 'Conferma ordine 4421', 'Confermiamo la spedizione dei profili per giovedì.', 5],
  ['amministrazione@palestraomega.it', 'Palestra Omega', 't-palestra', 'Vetrate ingresso palestra', 'Dobbiamo sostituire le vetrate dell ingresso, circa 10 m² di vetro antinfortunistico. Preventivo possibile?', 6],
  ['tracking@brt.it', 'BRT', 't-spedizione', 'La tua spedizione è in consegna', 'Il pacco 8812 sarà consegnato oggi entro le 18.', 6],
  ['s.ferrero@outlook.it', 'Silvia Ferrero', 't-ferrero', 'Porta filomuro', 'Mi serve una porta filomuro per il bagno, misura 80x210. Quanto costa?', 6],
]

export const MESSAGGI_MOCK: MessaggioEmail[] = DATI.map(
  ([email, nome, threadId, oggetto, testo, giorno], indice) => ({
    providerMessageId: `mock-${String(indice + 1).padStart(2, '0')}`,
    threadId,
    from: { email, name: nome },
    to: ['mario@serramentivalsesia.it'],
    subject: oggetto,
    bodyText: testo,
    attachments: [],
    receivedAt: new Date(`2026-12-0${giorno}T09:${String(10 + indice).padStart(2, '0')}:00Z`),
  }),
)

export class MockConnector implements MailConnector {
  private inviati: Array<{ bozza: BozzaEmail; threadId: string | null; providerMessageId: string }> = []
  private contatore = 0

  constructor(private readonly messaggi: MessaggioEmail[] = MESSAGGI_MOCK) {}

  async connect(): Promise<EsitoConnessione> {
    return { email: 'mario@serramentivalsesia.it', scopes: PERMESSI.gmail.scopes }
  }

  async listNewMessages(sinceCursor: string | null): Promise<EsitoLettura> {
    const da = sinceCursor ? Number(sinceCursor) : 0
    const nuovi = this.messaggi.slice(da)
    return { messaggi: nuovi, cursor: String(da + nuovi.length) }
  }

  async getThread(threadId: string): Promise<MessaggioEmail[]> {
    return this.messaggi.filter((messaggio) => messaggio.threadId === threadId)
  }

  async createDraft(bozza: BozzaEmail): Promise<{ providerDraftId: string }> {
    this.contatore += 1
    return { providerDraftId: `bozza-${this.contatore}` }
  }

  async send(bozza: BozzaEmail, threadId?: string | null) {
    this.contatore += 1
    const providerMessageId = `inviato-${this.contatore}`
    const conversazione = threadId ?? `thread-nuovo-${this.contatore}`
    this.inviati.push({ bozza, threadId: conversazione, providerMessageId })
    return { providerMessageId, threadId: conversazione }
  }

  async disconnect(): Promise<void> {
    this.inviati = []
  }

  /** Cosa è partito e dentro quale thread: solo per i test. */
  get inviate() {
    return this.inviati
  }
}

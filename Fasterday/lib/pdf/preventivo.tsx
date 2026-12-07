import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer'

/**
 * PDF del preventivo, in stile Fasterday: sobrio, senza colori accesi.
 * Gli importi arrivano già in centesimi e si formattano qui.
 */

export type DatiPdf = {
  azienda: { nome: string; logoUrl?: string | null; colore?: string | null; email?: string | null }
  numero: string
  data: string
  validoFino?: string | null
  cliente: { nome: string; email?: string | null }
  righe: Array<{ descrizione: string; qty: number; unitario: number; totale: number }>
  totali: { imponibile: number; iva: number; totale: number }
  condizioni: { pagamento?: string | null; resa?: string | null; note?: string | null }
}

const euro = (centesimi: number) =>
  new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(centesimi / 100)

const stili = StyleSheet.create({
  pagina: { paddingTop: 44, paddingBottom: 48, paddingHorizontal: 44, fontSize: 10, color: '#141413' },
  testata: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  logo: { width: 150, height: 26, objectFit: 'contain' },
  azienda: { fontSize: 12, fontWeight: 500 },
  etichetta: { fontSize: 8, color: '#6b6b6b', textTransform: 'uppercase', letterSpacing: 0.6 },
  titolo: { fontSize: 18, fontWeight: 500, marginTop: 26, marginBottom: 4 },
  meta: { fontSize: 9, color: '#6b6b6b' },
  tabella: { marginTop: 18, borderTopWidth: 1, borderTopColor: '#e6e6e6' },
  riga: { flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 0.5, borderBottomColor: '#eeeeee' },
  descrizione: { flex: 4 },
  numero: { flex: 1, textAlign: 'right' },
  totaleRiga: { flex: 1.4, textAlign: 'right' },
  totali: { marginTop: 14, alignSelf: 'flex-end', width: '45%' },
  rigaTotale: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  rigaTotaleForte: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 6,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#141413',
    fontSize: 12,
    fontWeight: 500,
  },
  condizioni: { marginTop: 26, fontSize: 8.5, color: '#4a4a4a', lineHeight: 1.5 },
  piede: { position: 'absolute', bottom: 26, left: 44, right: 44, fontSize: 7.5, color: '#9a9a9a' },
})

export function DocumentoPreventivo({ dati }: { dati: DatiPdf }) {
  return (
    <Document title={`Preventivo ${dati.numero}`} author={dati.azienda.nome}>
      <Page size="A4" style={stili.pagina}>
        <View style={stili.testata}>
          <View>
            {dati.azienda.logoUrl ? (
              <Image src={dati.azienda.logoUrl} style={stili.logo} />
            ) : (
              <Text style={stili.azienda}>{dati.azienda.nome}</Text>
            )}
            {dati.azienda.email ? <Text style={stili.meta}>{dati.azienda.email}</Text> : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={stili.etichetta}>Preventivo</Text>
            <Text style={stili.azienda}>{dati.numero}</Text>
            <Text style={stili.meta}>{dati.data}</Text>
            {dati.validoFino ? <Text style={stili.meta}>valido fino al {dati.validoFino}</Text> : null}
          </View>
        </View>

        <Text style={stili.titolo}>Preventivo</Text>
        <Text style={stili.meta}>Per {dati.cliente.nome}</Text>

        <View style={stili.tabella}>
          <View style={[stili.riga, { borderBottomWidth: 1, borderBottomColor: '#e6e6e6' }]}>
            <Text style={[stili.descrizione, stili.etichetta]}>Descrizione</Text>
            <Text style={[stili.numero, stili.etichetta]}>Q.tà</Text>
            <Text style={[stili.numero, stili.etichetta]}>Unitario</Text>
            <Text style={[stili.totaleRiga, stili.etichetta]}>Totale</Text>
          </View>

          {dati.righe.map((riga, indice) => (
            <View key={`${riga.descrizione}-${indice}`} style={stili.riga}>
              <Text style={stili.descrizione}>{riga.descrizione}</Text>
              <Text style={stili.numero}>{riga.qty}</Text>
              <Text style={stili.numero}>{euro(riga.unitario)}</Text>
              <Text style={stili.totaleRiga}>{euro(riga.totale)}</Text>
            </View>
          ))}
        </View>

        <View style={stili.totali}>
          <View style={stili.rigaTotale}>
            <Text>Imponibile</Text>
            <Text>{euro(dati.totali.imponibile)}</Text>
          </View>
          <View style={stili.rigaTotale}>
            <Text>IVA 22%</Text>
            <Text>{euro(dati.totali.iva)}</Text>
          </View>
          <View style={stili.rigaTotaleForte}>
            <Text>Totale</Text>
            <Text>{euro(dati.totali.totale)}</Text>
          </View>
        </View>

        <View style={stili.condizioni}>
          {dati.condizioni.pagamento ? <Text>Pagamento: {dati.condizioni.pagamento}</Text> : null}
          {dati.condizioni.resa ? <Text>Consegna: {dati.condizioni.resa}</Text> : null}
          {dati.condizioni.note ? <Text>{dati.condizioni.note}</Text> : null}
        </View>

        <Text style={stili.piede}>
          {dati.azienda.nome} · preventivo {dati.numero} · documento generato da Fasterday
        </Text>
      </Page>
    </Document>
  )
}

export async function renderPreventivoPdf(dati: DatiPdf): Promise<Buffer> {
  return renderToBuffer(<DocumentoPreventivo dati={dati} />)
}

module.exports=[90691,a=>{"use strict";var b=a.i(58776),c=a.i(6294),d=a.i(71724),e=a.i(80473),f=a.i(5954),g=a.i(55744),h=a.i(6033);let i=d.z.object({is_quote_request:e.z.boolean(),language:f.z.string().min(2).max(5).default("it"),customer:d.z.object({name:f.z.string().nullable(),vat:f.z.string().nullable(),contact:f.z.string().nullable()}),items:g.z.array(d.z.object({description:f.z.string().min(1),quantity:h.z.number().nullable(),uom:f.z.string().nullable(),dimensions:f.z.string().nullable(),material:f.z.string().nullable(),notes:f.z.string().nullable(),requested_delivery:f.z.string().nullable()})).max(60),global:d.z.object({deadline:f.z.string().nullable(),budget:f.z.string().nullable(),delivery_place:f.z.string().nullable()}),missing_fields:g.z.array(f.z.string()).max(30)}),j=`Sei un estrattore di dati per un ufficio commerciale italiano.
Leggi il messaggio del cliente e restituisci SOLO un oggetto JSON con questa forma esatta:
{
  "is_quote_request": boolean,
  "language": "it",
  "customer": { "name": string|null, "vat": string|null, "contact": string|null },
  "items": [
    {
      "description": string,
      "quantity": number|null,
      "uom": string|null,
      "dimensions": string|null,
      "material": string|null,
      "notes": string|null,
      "requested_delivery": string|null
    }
  ],
  "global": { "deadline": string|null, "budget": string|null, "delivery_place": string|null },
  "missing_fields": string[]
}

Regole inderogabili:
1. Non inventare nulla. Se un dato non \xe8 scritto nel messaggio, metti null e aggiungi il nome del campo a missing_fields.
2. Non calcolare prezzi, sconti o totali: non \xe8 il tuo compito.
3. Le quantit\xe0 sono numeri; se il cliente scrive "una decina" metti null e segnala la quantit\xe0 in missing_fields.
4. Non tradurre le descrizioni: copiale come sono scritte.
5. Se il messaggio non \xe8 una richiesta di preventivo, is_quote_request \xe8 false e items resta vuoto.
Rispondi con il JSON e nient'altro.`;a.s(["f",0,async function(a){let d,e=a.testo.trim();if(e.length<10)return{ok:!1,errore:"Messaggio troppo corto per essere letto."};for(let f=0;f<2;f+=1){let f,g=await (0,c.h)({sistema:j,utente:function(a,b){let c=`Messaggio del cliente:
"""
${a.slice(0,8e3)}
"""`;return b?`${c}

La risposta precedente non rispettava lo schema (${b}). Restituisci un JSON valido e completo.`:c}(e,d),compito:"extract"});if(!g.ok)return{ok:!1,errore:g.errore};try{f=JSON.parse(g.testo)}catch{d="il testo non era JSON";continue}let h=i.safeParse(f);if(!h.success){d=h.error.issues.slice(0,3).map(a=>`${a.path.join(".")||"radice"}: ${a.message}`).join("; ");continue}let k=h.data,l=(0,b.P)(k.items.map(a=>a.description),a.prodotti);return{ok:!0,esito:{estrazione:k,righe:k.items.map((a,b)=>({description:a.description,quantity:a.quantity,uom:a.uom,abbinamento:l[b]??{productId:null,sku:null,nome:null,confidenza:0,alternative:[]}})),modello:(0,c.M)()}}}return{ok:!1,errore:`Il modello non ha rispettato lo schema (${d??"motivo ignoto"}).`}}],90691)}];

//# sourceMappingURL=lib_ai_extract_ts_1-d6feitfb7c8._.js.map
-- Seed demo Fasterday — azienda serramenti con 40 prodotti e listino.
-- Idempotente: si può rieseguire senza duplicare (slug e sku univoci).

insert into organizations (name, slug, quote_color, reply_email)
values ('Serramenti Valsesia', 'serramenti-valsesia', '#141413', 'preventivi@serramentivalsesia.it')
on conflict (slug) do nothing;

insert into settings (organization_id)
select id from organizations where slug = 'serramenti-valsesia'
on conflict (organization_id) do nothing;

insert into commercial_terms (organization_id, payment_terms, validity_days, delivery_terms, notes_legal)
select id,
       'Bonifico 30 giorni data fattura.',
       30,
       'Franco nostro stabilimento, resa 15 giorni lavorativi salvo conferma.',
       'Prezzi IVA esclusa. Posa esclusa salvo indicazione. Le misure vanno verificate in sopralluogo.'
from organizations
where slug = 'serramenti-valsesia'
  and not exists (select 1 from commercial_terms c where c.organization_id = organizations.id);

insert into pricing_rules (organization_id, type, params, priority)
select id, 'margin_floor', '{"min_bps": 1500}'::jsonb, 10
from organizations where slug = 'serramenti-valsesia'
  and not exists (select 1 from pricing_rules p where p.organization_id = organizations.id and p.type = 'margin_floor');

insert into pricing_rules (organization_id, type, params, priority)
select id, 'volume_tier', '{"tiers": [{"min_qty": 10, "discount_bps": 700}, {"min_qty": 25, "discount_bps": 1200}]}'::jsonb, 20
from organizations where slug = 'serramenti-valsesia'
  and not exists (select 1 from pricing_rules p where p.organization_id = organizations.id and p.type = 'volume_tier');

insert into pricing_rules (organization_id, type, params, priority)
select id, 'customer_discount', '{"default_bps": 0, "by_customer": {}}'::jsonb, 30
from organizations where slug = 'serramenti-valsesia'
  and not exists (select 1 from pricing_rules p where p.organization_id = organizations.id and p.type = 'customer_discount');

insert into pricing_rules (organization_id, type, params, priority)
select id, 'shipping', '{"base_cents": 9000, "free_over_cents": 500000, "per_km_cents": 0}'::jsonb, 40
from organizations where slug = 'serramenti-valsesia'
  and not exists (select 1 from pricing_rules p where p.organization_id = organizations.id and p.type = 'shipping');

insert into products (organization_id, sku, name, description, uom, attributes)
select o.id, v.sku, v.nome, v.descrizione, v.uom, v.attributi
from organizations o,
     (values
       ('FIN-70-BIA', 'Finestra PVC 70 mm bianca', 'Profilo a 5 camere, vetrocamera 4-16-4, ferramenta standard.', 'm²', '{"cost_cents": 16500, "material": "PVC", "linea": "Base", "trasmittanza": "1.3 W/m²K"}'::jsonb),
       ('FIN-70-ANT', 'Finestra PVC 70 mm antracite', 'Profilo a 5 camere, finitura antracite opaca, vetrocamera 4-16-4.', 'm²', '{"cost_cents": 17800, "material": "PVC", "linea": "Base", "trasmittanza": "1.3 W/m²K"}'::jsonb),
       ('FIN-82-BIA', 'Finestra PVC 82 mm bianca', 'Profilo a 6 camere, triplo vetro, trasmittanza 0.9.', 'm²', '{"cost_cents": 21000, "material": "PVC", "linea": "Comfort", "trasmittanza": "0.9 W/m²K"}'::jsonb),
       ('FIN-82-ANT', 'Finestra PVC 82 mm antracite', 'Profilo a 6 camere, finitura antracite, triplo vetro.', 'm²', '{"cost_cents": 22400, "material": "PVC", "linea": "Comfort", "trasmittanza": "0.9 W/m²K"}'::jsonb),
       ('FIN-ALL-70', 'Finestra alluminio 70 mm', 'Alluminio a taglio freddo, vetrocamera basso emissivo.', 'm²', '{"cost_cents": 29500, "material": "Alluminio", "linea": "Base", "trasmittanza": "1.5 W/m²K"}'::jsonb),
       ('FIN-ALL-TAGL', 'Finestra alluminio taglio termico', 'Alluminio a taglio termico, taglio 70 mm, vetrocamera selettivo.', 'm²', '{"cost_cents": 34000, "material": "Alluminio", "linea": "Comfort", "trasmittanza": "1.1 W/m²K"}'::jsonb),
       ('FIN-LEG-68', 'Finestra legno-alluminio 68 mm', 'Anima in legno, rivestimento esterno in alluminio.', 'm²', '{"cost_cents": 39000, "material": "Legno-alluminio", "linea": "Premium", "trasmittanza": "1.1 W/m²K"}'::jsonb),
       ('FIN-LEG-78', 'Finestra legno-alluminio 78 mm', 'Anima in legno, rivestimento in alluminio, triplo vetro.', 'm²', '{"cost_cents": 44500, "material": "Legno-alluminio", "linea": "Premium", "trasmittanza": "0.8 W/m²K"}'::jsonb),
       ('FIN-VAS-BIA', 'Finestra vasistas PVC', 'Apertura a vasistas, profilo 70 mm bianco.', 'm²', '{"cost_cents": 18500, "material": "PVC", "linea": "Base", "trasmittanza": "1.3 W/m²K"}'::jsonb),
       ('FIN-BIL-BIA', 'Finestra bilaterale PVC', 'Due ante, profilo 70 mm bianco, ferramenta con maniglia centralizzata.', 'm²', '{"cost_cents": 26500, "material": "PVC", "linea": "Base", "trasmittanza": "1.3 W/m²K"}'::jsonb),
       ('PFIN-70-BIA', 'Portafinestra PVC 70 mm bianca', 'Portafinestra a una anta, profilo 70 mm bianco, soglia inclusa.', 'm²', '{"cost_cents": 18000, "material": "PVC", "linea": "Base", "trasmittanza": "1.3 W/m²K"}'::jsonb),
       ('PFIN-70-ANT', 'Portafinestra PVC 70 mm antracite', 'Portafinestra a una anta, finitura antracite, soglia inclusa.', 'm²', '{"cost_cents": 19300, "material": "PVC", "linea": "Base", "trasmittanza": "1.3 W/m²K"}'::jsonb)
     ) as v(sku, nome, descrizione, uom, attributi)
where o.slug = 'serramenti-valsesia'
on conflict (organization_id, sku) do nothing;
insert into products (organization_id, sku, name, description, uom, attributes)
select o.id, v.sku, v.nome, v.descrizione, v.uom, v.attributi
from organizations o,
     (values
       ('PFIN-82-BIA', 'Portafinestra PVC 82 mm bianca', 'Profilo a 6 camere, triplo vetro, anta a battente.', 'm²', '{"cost_cents": 22800, "material": "PVC", "linea": "Comfort", "trasmittanza": "0.9 W/m²K"}'::jsonb),
       ('PFIN-ALL', 'Portafinestra alluminio taglio termico', 'Alluminio a taglio termico, soglia a filo pavimento.', 'm²', '{"cost_cents": 37000, "material": "Alluminio", "linea": "Comfort", "trasmittanza": "1.1 W/m²K"}'::jsonb),
       ('PFIN-LEG', 'Portafinestra legno-alluminio', 'Anima in legno con rivestimento esterno in alluminio.', 'm²', '{"cost_cents": 43500, "material": "Legno-alluminio", "linea": "Premium", "trasmittanza": "0.9 W/m²K"}'::jsonb),
       ('POR-COR-INT', 'Porta interna tamburata', 'Porta a battente tamburata, telaio in abete, finitura liscia.', 'pz', '{"cost_cents": 19000, "material": "Legno", "linea": "Base"}'::jsonb),
       ('POR-COR-BLIND', 'Porta interna cieca laccata', 'Porta cieca laccata bianca, telaio registrabile.', 'pz', '{"cost_cents": 28500, "material": "Legno", "linea": "Comfort"}'::jsonb),
       ('POR-FILO', 'Porta filomuro', 'Porta a scomparsa filomuro, controtelaio in alluminio incluso.', 'pz', '{"cost_cents": 38000, "material": "Legno", "linea": "Premium"}'::jsonb),
       ('POR-ING-BLIND', 'Porta d''ingresso blindata', 'Classe 3, serratura con cilindro europeo, pannello isolato.', 'pz', '{"cost_cents": 132000, "material": "Acciaio", "linea": "Premium"}'::jsonb),
       ('POR-ING-LEG', 'Porta d''ingresso in legno', 'Porta d''ingresso in rovere, serratura di sicurezza.', 'pz', '{"cost_cents": 98000, "material": "Legno", "linea": "Comfort"}'::jsonb),
       ('POR-SCORR', 'Porta scorrevole a muro', 'Sistema scorrevole a muro, binario e carrelli inclusi.', 'pz', '{"cost_cents": 52000, "material": "Legno", "linea": "Comfort"}'::jsonb),
       ('POR-BIL', 'Porta a due ante', 'Porta interna a due ante, telaio in abete.', 'pz', '{"cost_cents": 66000, "material": "Legno", "linea": "Comfort"}'::jsonb),
       ('SCA-ALL-PRS', 'Scuro alluminio a lamelle', 'Scuro avvolgibile in alluminio pressopiegato, lamelle da 8 mm.', 'm²', '{"cost_cents": 14800, "material": "Alluminio", "linea": "Base"}'::jsonb),
       ('SCA-PVC', 'Scuro in PVC', 'Scuro avvolgibile in PVC, lamelle da 10 mm.', 'm²', '{"cost_cents": 11900, "material": "PVC", "linea": "Base"}'::jsonb),
       ('TAP-ALL', 'Tapparella alluminio motorizzata', 'Tapparella motorizzata con radiocomando, coibentata.', 'm²', '{"cost_cents": 17500, "material": "Alluminio", "linea": "Comfort"}'::jsonb),
       ('TAP-PVC', 'Tapparella PVC', 'Tapparella in PVC con manovra a nastro.', 'm²', '{"cost_cents": 10200, "material": "PVC", "linea": "Base"}'::jsonb)
     ) as v(sku, nome, descrizione, uom, attributi)
where o.slug = 'serramenti-valsesia'
on conflict (organization_id, sku) do nothing;
insert into products (organization_id, sku, name, description, uom, attributes)
select o.id, v.sku, v.nome, v.descrizione, v.uom, v.attributi
from organizations o,
     (values
       ('ZAN-FISSA', 'Zanzariera fissa alluminio', 'Telaio in alluminio anodizzato, rete in fibra di vetro.', 'm²', '{"cost_cents": 5800, "material": "Alluminio", "linea": "Base"}'::jsonb),
       ('ZAN-PLIS', 'Zanzariera plissettata', 'Rete plissettata a scomparsa, scorrimento laterale.', 'm²', '{"cost_cents": 11200, "material": "Alluminio", "linea": "Comfort"}'::jsonb),
       ('ZAN-ROLL', 'Zanzariera a rullo', 'Rullo avvolgibile verticale, freno di discesa.', 'm²', '{"cost_cents": 9400, "material": "Alluminio", "linea": "Base"}'::jsonb),
       ('ACC-MAN-BIA', 'Maniglia bianca', 'Maniglia in alluminio verniciato bianco, standard.', 'pz', '{"cost_cents": 780, "material": "Alluminio", "linea": "Base"}'::jsonb),
       ('ACC-MAN-ANT', 'Maniglia antracite', 'Maniglia in alluminio verniciato antracite.', 'pz', '{"cost_cents": 890, "material": "Alluminio", "linea": "Base"}'::jsonb),
       ('ACC-MAN-OTT', 'Maniglia ottonata', 'Maniglia in ottone lucido, finitura tradizionale.', 'pz', '{"cost_cents": 1750, "material": "Ottone", "linea": "Premium"}'::jsonb),
       ('ACC-CERN', 'Cerniera rinforzata', 'Cerniera a scomparsa portata maggiorata.', 'pz', '{"cost_cents": 460, "material": "Acciaio", "linea": "Base"}'::jsonb),
       ('ACC-SOGLIA', 'Soglia in alluminio', 'Soglia a gocciolatoio per portefinestre.', 'pz', '{"cost_cents": 1500, "material": "Alluminio", "linea": "Base"}'::jsonb),
       ('ACC-DAV-ALL', 'Davanzale in alluminio', 'Davanzale pressopiegato con gocciolatoio, su misura.', 'pz', '{"cost_cents": 3300, "material": "Alluminio", "linea": "Base"}'::jsonb),
       ('ACC-VAS-ALL', 'Vassoio raccolta acqua', 'Vassoio in alluminio per portefinestre.', 'pz', '{"cost_cents": 1900, "material": "Alluminio", "linea": "Base"}'::jsonb),
       ('VET-DOPPIO', 'Vetrocamera 4-16-4', 'Doppio vetro camera standard, canalina allineata.', 'm²', '{"cost_cents": 3900, "material": "Vetro", "linea": "Base", "trasmittanza": "2.7 W/m²K"}'::jsonb),
       ('VET-BASSO', 'Vetrocamera basso emissivo', 'Vetrocamera con deposito basso emissivo e argon.', 'm²', '{"cost_cents": 5600, "material": "Vetro", "linea": "Comfort", "trasmittanza": "1.3 W/m²K"}'::jsonb),
       ('VET-SELETT', 'Vetrocamera selettivo', 'Vetrocamera selettivo con controllo solare.', 'm²', '{"cost_cents": 7200, "material": "Vetro", "linea": "Comfort", "trasmittanza": "1.1 W/m²K"}'::jsonb),
       ('VET-ANTINF', 'Vetro antinfortunistico', 'Vetro stratificato di sicurezza 33.1.', 'm²', '{"cost_cents": 8900, "material": "Vetro", "linea": "Premium"}'::jsonb)
     ) as v(sku, nome, descrizione, uom, attributi)
where o.slug = 'serramenti-valsesia'
on conflict (organization_id, sku) do nothing;

-- Listino: prezzo base per ogni prodotto, più una fascia a 10 pezzi per i più venduti.
insert into price_entries (organization_id, product_id, unit_price_cents, min_qty)
select p.organization_id, p.id, v.prezzo, v.min_qty
from products p
join organizations o on o.id = p.organization_id and o.slug = 'serramenti-valsesia'
join (values
  ('FIN-70-BIA', 24900, 1), ('FIN-70-ANT', 26900, 1), ('FIN-82-BIA', 31500, 1), ('FIN-82-ANT', 33500, 1),
  ('FIN-ALL-70', 42000, 1), ('FIN-ALL-TAGL', 48500, 1), ('FIN-LEG-68', 56000, 1), ('FIN-LEG-78', 63500, 1),
  ('FIN-VAS-BIA', 27900, 1), ('FIN-BIL-BIA', 38900, 1),
  ('PFIN-70-BIA', 26900, 1), ('PFIN-70-ANT', 28900, 1), ('PFIN-82-BIA', 33900, 1), ('PFIN-ALL', 52500, 1),
  ('PFIN-LEG', 61000, 1),
  ('POR-COR-INT', 28500, 1), ('POR-COR-BLIND', 42000, 1), ('POR-FILO', 56000, 1), ('POR-ING-BLIND', 189000, 1),
  ('POR-ING-LEG', 145000, 1), ('POR-SCORR', 78000, 1), ('POR-BIL', 96000, 1),
  ('SCA-ALL-PRS', 22500, 1), ('SCA-PVC', 18500, 1), ('TAP-ALL', 26500, 1), ('TAP-PVC', 15900, 1),
  ('ZAN-FISSA', 9500, 1), ('ZAN-PLIS', 17500, 1), ('ZAN-ROLL', 14900, 1),
  ('ACC-MAN-BIA', 1450, 1), ('ACC-MAN-ANT', 1650, 1), ('ACC-MAN-OTT', 2900, 1), ('ACC-CERN', 890, 1),
  ('ACC-SOGLIA', 2600, 1), ('ACC-DAV-ALL', 5400, 1), ('ACC-VAS-ALL', 3200, 1),
  ('VET-DOPPIO', 6800, 1), ('VET-BASSO', 9200, 1), ('VET-SELETT', 11500, 1), ('VET-ANTINF', 13900, 1),
  ('FIN-70-BIA', 23100, 10), ('PFIN-70-BIA', 25000, 10), ('POR-COR-INT', 26500, 10),
  ('ZAN-PLIS', 16300, 10), ('VET-DOPPIO', 6300, 10)
) as v(sku, prezzo, min_qty) on v.sku = p.sku
where not exists (
  select 1 from price_entries pe
  where pe.product_id = p.id and pe.min_qty = v.min_qty and pe.unit_price_cents = v.prezzo
);


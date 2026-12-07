# Incroci inclinati sulle strade ripide

Type: prototype
Status: open
Blocked by: 30

## Question

Oggi ogni incrocio è un altipiano piatto (`roadnet.ts`: una quota per gruppo di incroci, raggio + 1 m in piano) e le
sezioni delle strade sono orizzontali. Su una strada ripida l'auto passa dal 13–21% allo 0% in un punto solo: sulla
SP31 restano 3 incroci che danno un colpo da 8–16 g a 70–95 km/h (misure del ticket 30, `tmp-vista/auto2.mjs`):
- Via Sant'Anna, 3313,−2336 e 3323,−2322 (salita al 13–21% da tutti e due i lati);
- 2604,−424;
- 4419,−3197.

Come si fanno incroci inclinati (un piano per incrocio, come sulle strade vere di montagna) senza gradini con le strade
che ci arrivano.

Già provato nel ticket 30 e tolto: piano ai minimi quadrati sul profilo naturale delle strade entro raggio + 10 m,
pendenza al più 12%. Gli spigoli sulla SP31 scendono a 11,7 punti e non resta nessun dosso sotto i 100 km/h, ma le
bocche delle strade laterali restano orizzontali: dislivello fino a ~66 cm (0,12 × 5,5 m), gradini da 181 a 1362,
strade interrotte da 65 a 813 nella verifica della rete.

Da decidere e misurare:
- pendenza trasversale delle bocche: la sezione della strada si inclina come il piano dell'incrocio alla bocca e torna
  orizzontale in qualche metro; deve valere per carreggiata, marciapiedi, cordoli, banchine, guardrail e scarpate
  (`streets.ts`, `embankments`), che oggi prendono la quota del centro (`off`);
- l'angolo spostato fino al nodo in `streets.ts` deve seguire il piano (`p[2] + j[2] − c[2]`);
- `tests/rete.ts` oggi vuole l'incrocio a quota comune (±5 cm): diventa "complanare entro 5 cm";
- pendenza massima del piano (8–12%) e incroci in città, che restano piatti.

Vincoli: difetti della rete non sopra quelli di oggi (2304, limite 2500), `salita.bin` rigenerato, `npm test` verde,
piloti automatici della SP31 senza urti oltre 8 g fino a 108 km/h.

Fatto quando: i 3 incroci della SP31 senza colpi, verifica della rete pari o migliore, foto prima e dopo di un incrocio
in salita.

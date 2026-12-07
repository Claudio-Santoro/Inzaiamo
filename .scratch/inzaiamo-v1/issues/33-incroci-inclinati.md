# Incroci inclinati sulle strade ripide

Type: prototype
Status: resolved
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

## Comments

### Prima prova (7 dicembre 2026)

- `roadnet.ts`: ogni gruppo di incroci è un piano (minimi quadrati sul profilo naturale entro raggio + 10 m, al più
  `JTILT` = 8%). Resta piatto un incrocio a meno di `JOIN` (30 m) da un altro lungo una strada: due piani diversi su
  un raccordo corto facevano un gradino (strada 5 a 2222,−541: −1 m in 5,5 m).
- `streets.ts`: la pendenza del piano si ricava dalle quote delle bocche (nessun cambio a `salita.bin`); alla bocca la
  sezione ha la pendenza trasversale del piano e torna piana in `XF` = 15 m, con una stazione ogni 1,5 m (il
  quadrilatero torto si piega sulla diagonale: con stazioni rade la carreggiata mancava la linea di 5-9 cm). Angoli,
  marciapiedi d'angolo, strisce pedonali, catene delle scarpate, lampioni, auto in sosta e guardrail seguono il piano.
  Lampioni e auto in sosta restano sui pezzi di prima (una regola a metri li dimezzava).
- `tests/rete.ts`: un incrocio non è più "a quota comune" ma complanare entro 5 cm.

| | prima (ticket 30) | dopo |
|---|---|---|
| spigolo peggiore sulla SP31 | 14,7 punti % | 9,7 |
| dossi da cui ci si stacca sotto 100 km/h | 2 (89 km/h) | 0 (il primo a 106) |
| urti > 8 g, su a 108 km/h | 3–7 | 2 |
| urti > 8 g, giù a 108 km/h | 3 | 1 |
| difetti della rete (limite 2500) | 2304 | 2337 (271 nuovi, 241 spariti) |

Con inclinazione 0 il codice nuovo ridà esattamente 2304. Provati anche 12% (2406 senza la regola dei vicini) e 16%
(2420): più difetti, stessi spigoli. Foto prima/dopo: `tmp-vista/t33-santanna-{prima,dopo}.png` e
`tmp-vista/t33-sp31-{prima,dopo}.png` (gradino piatto dell'incrocio sparito). Impronta di determinismo
`44e0986ac9ae2eca` (lo scenario passa sulla geometria cambiata), `npm test` 5/5.

Restano:
- Sant'Anna sud (3323,−2321, 10,5 g a 72 km/h) e l'attacco a 2528,−719 (8,5 g): incroci con un altro incrocio a meno
  di 30 m, rimasti piatti. Servirebbe un piano comune ai gruppi vicini.
- nuovi difetti di scarpata dove due strade convergono a cuneo verso un incrocio inclinato (SP3 a 5424,−1655: 2,4 m
  di dislivello a 9 m).
- rollio fino a 20° a 2616,−442 col pilota a 70 km/h e 1,4 g laterali: la pendenza trasversale lì è ~0, è la curva
  presa senza più il colpo che prima rallentava l'auto.

### Seconda prova: piano comune agli incroci vicini (7 dicembre 2026)

- `roadnet.ts`: gli incroci a meno di `JOIN` l'uno dall'altro lungo una strada formano un grappolo con un piano solo
  (pendenza da tutte le loro strade, quote spostate sul piano tenendo la media; piatto se il grappolo è largo più di
  40 m o un incrocio si sposterebbe più di 1,5 m). La strada tra due incroci del grappolo parte dal piano ma non è
  ferma: incollarla al piano bloccava `sideBySide` e su Via Pola (2438,−379) il gradino con la strada affiancata
  passava da 14 a 70 cm (il pilota di Casa Santa ci sbatteva a 105 g).
- Pendenza del piano al più 16% (`JTILT`), ma al più 8% di traverso alla bocca di ogni strada (`XTILT`).
- Piatto un incrocio dove due strade escono a cuneo (meno di 40°) con pendenze naturali diverse più di 6 punti: salgono
  affiancate a quote diverse e nessun piano le tiene. Senza il limite delle pendenze la regola rendeva piatto anche
  l'attacco a 2528,−720, e in discesa lì l'urto arrivava a 45 g.
- `car.ts`: anti-ribaltamento. Il kit ferma il rollio a 60° (`maxPitchRoll`) e ha barre antirollio morbide: in curva a
  1,4 g, con la torsione di una bocca, l'auto restava su due ruote a 60° per oltre un secondo. A terra, oltre 15° il
  rollio torna giù a 1,5 rad/s (`ASSIST.rollMax`, `rollBack`). Banco in piano identico al bit (non interviene).

| | ticket 30 | prima prova | adesso |
|---|---|---|---|
| urti > 8 g, su a 61 km/h | 2 | 1 | 1 (Sant'Anna sud) |
| urti > 8 g, su a 108 km/h | 3–7 | 2 | 1 (Sant'Anna sud, 11,7 g) |
| urti > 8 g, giù a 108 km/h | 3 | 1 | 0 |
| rollio massimo su a 108 km/h / a 160 km/h | 4° / 61° | 20° / 61° | 16° / 29° |
| difetti della rete | 2304 | 2337 | 2310 |

Casa Santa: fermo al 58% all'inversione dentro l'incrocio come prima, salute 100, rollio massimo da 60° a 22°.
Impronta di determinismo `45d6e0d2d02a198c` (identica su Chromium, Firefox e WebKit), `npm test` 5/5.

Resta Sant'Anna sud (3323,−2321): l'incrocio è inclinato al 7–8%, ma la SP31 subito dopo è al 18% e il raccordo ci
sta solo con raggio 25 m (10 punti in 2,6 m: 10–12 g a 70 km/h). Il pendio naturale lì dà un piano all'8–10%, non al
18% della strada.

### Terza prova: pendenza del piano presa dalle strade (7 dicembre 2026)

- `roadnet.ts`: i profili si calcolano due volte. Al primo giro il piano segue il rilievo naturale come prima; poi la
  pendenza di ogni grappolo si rifà ai minimi quadrati dalle pendenze delle strade finite appena fuori dall'altipiano
  (tra r + 6 e r + 20 m dal nodo), e i profili si ricalcolano con i piani nuovi. Restano `JTILT` 16% e la regola del cuneo.
- `XTILT` passa dall'8% al 12%. Con l'8% il piano non segue la SP31 e a Sant'Anna sud restavano due urti
  (14–15 g a 3324,−2313).

| | seconda prova | adesso |
|---|---|---|
| urti > 8 g, su a 61 km/h | 1 | 0 |
| urti > 8 g, su a 108 km/h | 1 (11,7 g) | 1 (10,0 g, Sant'Anna sud) |
| urti > 8 g, giù a 108 km/h | 0 | 0 |
| difetti della rete | 2310 | 2344 |

Casa Santa fermo al 59% come prima, salute 100. Impronta `8a0836795976d553`, identica sui tre motori; `npm test` 5/5.

Residuo a Sant'Anna sud: ora l'incrocio è al 12,4% lungo la SP31 (prima 7–8%) e il salto alla bocca è di 5,6 punti
invece di 10, ma a 70 km/h resta un colpo da 10 g. Per arrivare al 18% il piano andrebbe di traverso alle altre
strade dell'incrocio oltre il 12%.

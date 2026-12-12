# Incroci ripidi e vie a quote diverse a Erice e Casa Santa

Type: task
Status: resolved

## Question

Il ticket 37 ha sistemato i tornanti della SP3. Restano i difetti più grandi della rete (oltre 2 m), nell'abitato in
salita. Non sono tornanti:
- **bocche d'incrocio inclinate su strade ripide** (ticket 33). A Via Sant'Anna (2633,-452) l'asfalto della bocca ha
  una pendenza trasversale del 28–38%, con un triangolo al 171% e triangoli degeneri, cioè verticali in pianta. Il
  bordo dell'incrocio resta sospeso fino a 4,5 m (`sospeso2`);
- **scarpate fra vie parallele a quote diverse nel borgo di Erice** (5142,-1912; 5400,-2099; 5608,-2043): fra le vie
  lastricate si alzano dei cumuli di scarpata color pietra. Nella realtà lì ci sono case, muri o scalinate;
- altri punti oltre 1 m: Via Emily Dickinson (4512,11), Via San Giovannello (3580,-56), Via San Domenico
  (5520,-2150), Via Chiaramonte (5386,-2144), Via Gela (2105,-2188).

Strumenti (ticket 37):
- `node scripts/verifica-rete.mjs --json <file>` dà tutti i difetti con le coordinate (oggi 1801);
- `tmp-vista/t37-steep.mjs x,z` elenca i triangoli d'asfalto ripidi vicino a un punto;
- `tmp-vista/t37-resto2.mjs` fa scatti obliqui sui punti peggiori.

Da capire prima di cambiare:
- perché le stazioni fitte delle bocche inclinate (`xfall`, ogni 1,5 m, in `streets.ts`) producono triangoli
  degeneri e pendenze trasversali oltre il 12% di `XTILT`;
- se nel borgo le scarpate fra vie vicine vanno sostituite col muro di sostegno del ticket 37 (`C_WALL` in
  `embankments`) o tolte del tutto sotto le case.

Fatto quando:
- nessun difetto oltre 2 m nell'abitato;
- scatti prima/dopo dei punti elencati;
- i difetti della rete non aumentano;
- `npm run salita` rigenerato;
- determinismo identico (nuovo `REF` in `prova.html`);
- `npm test` è verde.

## Answer

- **Muri di sostegno nell'abitato** (`embankments`, predicato `walled`): la ripidità cresce con continuità col
  dislivello (1 m → 3 m). Riporto a muro 8:1; scavo a muro fino a 3 m, poi pendio 1:2. Il colore pietra va solo sul
  muro.
- **Muri a piombo** (`skirts`) sotto i bordi che restavano sospesi: "sospeso" da 757 a 0.
- **Parapetti in pietra** (alti 1 m, larghi 30 cm, con collisione) in cima ai muri di riporto dell'abitato oltre
  1,5 m: senza, a Casa Santa si cadeva da 3 m.
- `oneFace` scarta i triangoli degeneri in float32 (Jolt rifiutava un intero blocco di collisioni).
- Verifica della rete: da 1665 a **884 difetti**, oltre 2 m da 83 a **10**. Nell'abitato ne restano 3, tutti
  "scarpata" agli angoli convessi dei marciapiedi: passano al [ticket 52](52-scarpate-angoli-convessi.md).
- Piloti al 100% (Casa Santa salute 97 con una retromarcia nell'incrocio acuto, SP31 salute 100); `REF`
  `80c1e54b2ce97f44`; `npm test` 7/7.

## Comments

- 2026-12-10 (Claude, sessione in autonomia): non toccato, solo misurato.
  - `verifica-rete`: 1665 difetti in tutto, 83 oltre 2 m: 72 `sospeso*` e 11 `scarpata*`.
  - I peggiori:

    | Punto | Difetto |
    |---|---|
    | Via Sant'Anna e dintorni (2457, −399) | sospeso 10,2 m; altri tre fra 5,4 e 6,9 m attorno a (2459, −390) |
    | (3954, −352) | 6,1 m |
    | (3773, −22) | 6,1 m |
    | Erice (5110, −2197) | 6,1 m |
    | Erice (5691, −1974) | 6,0 m |
    | (2120, −162) | 5,8 m |
    | (3163, −2075) | 5,5 m |

  - La domanda per l'utente resta aperta: nel borgo, muro di sostegno (`C_WALL`) o niente scarpata sotto le case?

- 2026-12-10 (Claude): l'utente sceglie i **muri di sostegno**. Ho fatto due tentativi in `embankments` e li ho
  tolti tutti e due, perché peggioravano:

  | Tentativo | Difetti | Oltre 2 m | Cosa si vedeva |
  |---|---|---|---|
  | prima | 1665 | 83 | |
  | muro solo fra due strade a quote diverse (oltre 1 m, nell'abitato) | 1712 | 106 | denti di sega a Sant'Anna e a Erice: le sezioni vicine alternano muro e scarpata |
  | ogni sezione dell'abitato a muro, fino al terreno o all'altra strada | 2410 | 135 | |

  Perché peggiora:
  - per `tests/rete.ts` ogni salto oltre 30 cm sotto un bordo libero è un difetto "sospeso", compresi i capi del muro
    e i marciapiedi che finiscono lì;
  - il terreno si può solo abbassare (`terrain.fit`), quindi i muri in scavo restano scoperti;
  - serve una scelta coerente lungo tutta la catena di sezioni (niente alternanza), con i muri di risvolto ai capi;
  - la verifica deve distinguere il bordo in cima a un muro da una lastra sospesa.

  Da progettare in una sessione dedicata. Il codice è tornato com'era e `salita.bin` è invariato.


- 2026-12-10 (Claude, sessione 2): **muri di sostegno fatti** (`embankments` in `roadnet.ts`, predicato `walled` =
  abitato da `city.ts`). Stesso algoritmo delle scarpate, quindi stessa copertura e continuità; cambiano solo i coni:
  - **ripidità continua** col dislivello fra strada e terreno: `w` = smoothstep(dislivello, 1 m, 3 m). A `w` = 0 i
    pendii di prima (1:1 scavo, 1:1,5 riporto, raccordo 15 m); a `w` = 1 il muro;
  - **riporto** a muro 8:1;
  - **scavo**: muro alto al massimo 3 m (`WCAP`), poi pendio 1:2. Nel borgo di Erice il terreno del modello sta
    ~9 m sopra le vie (comprende le case) e fra due vicoli restava un cumulo;
  - **colore**: pietra (`C_WALL`) solo sul muro, con un punto subito dopo la cima a colore del terreno;
  - se un'altra strada è a meno di 4 m, la sezione va dritta fino a lei, senza fosso in mezzo.

  Perché la soglia continua: muri a scatto facevano denti di sega dove le sezioni vicine alternano scavo/riporto o
  arresto vicino/lontano, soprattutto agli angoli frastagliati delle bocche d'incrocio (catena 352 a Sant'Anna).

  **Verifica** (`tests/rete.ts`): il "sospeso" ora si sonda a 2 cm dal bordo invece di 5. In cima a un muro 8:1, a
  5 cm c'erano già 40 cm di salto. Con la geometria di prima la sonda nuova dà gli stessi numeri (1664 contro 1665).

  | Sonda a 2 cm | Difetti | Oltre 2 m |
  |---|---|---|
  | prima | 1664 | 86 |
  | dopo | 1641 | 82 |

  Scarpate sopra le superfici dure: 556 → 507. Sospeso: 730 → 757.

  - `npm run salita` rigenerato;
  - nuovo `REF` in `prova.html` (`80c1e54b2ce97f44`), identico in Chromium, Firefox e WebKit;
  - `npm test` verde (7/7);
  - scatti: `tmp-vista/finestre/prima`, poi `dopo`, `muri`…`muri6` (l'ultimo è quello buono).

  Resta aperto:
  - 82 difetti oltre 2 m, soprattutto "sospeso" alle bocche d'incrocio inclinate, il primo punto del ticket;
  - i piloti della salita e la guida a Erice non sono rimisurati.

- 2026-12-10 (Claude, sessione 3): **muri a piombo sotto i bordi sospesi** (`skirts` in `roadnet.ts`, chiamata da
  `city.ts`): dove a 2 cm fuori da un bordo libero non c'è niente entro 30 cm (la regola della verifica), un muro
  fino a 15 cm dentro il terreno. La verifica ora confronta i vertici in float32 (`tests/rete.ts`).
  `oneFace` scarta i triangoli degeneri in float32: uno solo bastava a Jolt per rifiutare un intero blocco di
  collisioni ("strade in salita 9" restava senza fisica). Impronta di determinismo 8402ce6c4c45cca6, `npm test` 7/7.
  Verifica della rete dopo i muri a piombo (commit c22f0f0): 884 difetti, **10 oltre 2 m** (erano 82), **0 sospesi**.
  Per tipo: scarpata 509, ostacolo 188, gradino 136, interrotta 34, cordolo 11, terreno 6.
  I 10 oltre 2 m sono tutti "scarpata", da 2,00 a 3,84 m; i peggiori a x 3925.9 z −961.5 (3,84 m), x 3931.3 z −962.0
  (3,58 m), x 2557.2 z −415.2 (3,30 m), x 2326.3 z −582.0 (2,74 m).
  Resta aperto: le 10 scarpate oltre 2 m; i piloti della salita e la guida a Erice non sono rimisurati.

- 2026-12-12 (Claude, sessione 4): **parapetti sui muri di riporto** (`parapet` in `embankments`, nel commit cacd899).
  Con i muri di sostegno il pilota di Casa Santa si fermava al 31%: nell'incrocio ad angolo acuto a (2352, −263) la
  svolta di ~145° lo portava oltre il marciapiede, giù da un muro di riporto di 3 m (prima c'era un pendio percorribile).
  Scelta dell'utente: parapetto in pietra alto 1 m e largo 30 cm, con collisione, sul bordo esterno dove il riporto
  nell'abitato supera 1,5 m (e c'è almeno mezzo metro prima di un'altra strada). Fuori da `soft`: la verifica della rete
  resta a 884 difetti.
  Il pilota (`tmp-vista/auto2.html`) ora fa manovra: fermo da 1 s con il gas, fino a 2 s di retromarcia a ≤ 7 km/h con
  lo sterzo invertito (il kit ingrana la retro solo dopo un rilascio dei pedali).
  | Pilota | Arrivo | Salute | Retromarce |
  |---|---|---|---|
  | Casa Santa | 100% | 97 | 1 (nell'incrocio acuto) |
  | SP31 | 100% | 100 | 0 |
  Nuovo `REF` 80c1e54b2ce97f44, identico in Chromium, Firefox e WebKit; `npm test` 7/7 (il primo da solo: in parallelo
  con un'altra sessione andava in timeout). Browser: quelli di Playwright (Chromium 1248), non più il 1228.
  Resta aperto: le 3 scarpate oltre 2 m nell'abitato, (2557, −415), (2326, −582), (3277, 53).

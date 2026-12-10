# Incroci ripidi e vie a quote diverse a Erice e Casa Santa

Type: task
Status: open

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


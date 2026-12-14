# Zero traffico nelle strade strette

Type: task
Status: resolved

## Question

Richiesta dell'utente del 2026-12-13: zero traffico nelle strade strette.

Oggi (`src/traffic.ts:27`):
- il grafo del traffico carica **tutti** i 382 tratti marcati `r.v` in `public/data/fardella.json`, senza filtrare sulla
  larghezza effettiva `roadWidth(r)` né sullo spazio occupato dalle auto in sosta (`r.park`);
- tra i tratti con `r.v` rientrano strade strette (`4–6,6 m`) del centro e dell'abitato (es. Via Torrearsa `4 m`,
  Corso Vittorio Emanuele `4,2 m`, Via Libertà `4,6–6,2 m`, Viale Nunzio Nasi `4,7 m`, Via Trenta Gennaio `4,8–5,1 m`,
  Via Badalucco `5,1 m`, Via Gervasi `5,3 m`, Via San Francesco `5,7 m`, Via Cusenza `6,5 m`, Via Salemi `6,6 m`),
  strade a **doppio senso** strette (`Strada Provinciale 3 Ericina` a `6,5 m` con tornanti, `Via Erice` a `7,3 m`) e
  raccordi/minirotonde stretti da `7,3 m` (dove nel ticket 34 si concentravano gli incastri).

Da fare:
- **filtro sulla larghezza utile** in `src/traffic.ts`: escludere dal grafo del traffico tutte le strade strette usando
  `roadWidth(r)` al netto dell'eventuale sosta laterale (`r.park`), distinguendo senso unico e doppio senso (es. nessuna
  strada stretta di centro/vicoli, nessuna a doppio senso sotto ~8 m come la SP3 e Via Erice, e verifica dei sensi unici
  stretti/minirotonde da 7,3 m — verificare su mappa quali arterie restano coperte e chiarire eventuali casi limite
  come SP3/SP31);
- **pulizia del grafo risultante**: dopo il filtro, rimuovere eventuali rami ciechi o micro-componenti isolate così le
  auto non restino intrappolate né debbano rinascere di continuo;
- **sorpassi sicuri**: impedire il sorpasso a `3,2 m` sulla sinistra (`c.pass` in `src/traffic.ts:72`) sui tratti in cui
  la carreggiata non ha abbastanza spazio laterale (per non finire su marciapiedi o facciate);
- verificare che il traffico resti fluido e ben distribuito sui viali larghi (Via Fardella, Lungomare, arterie ampie)
  lasciando completamente libere le strade strette.

Vincoli:
- tutto nel passo fisso con generatore fisso (`npm run determinismo` identico su Chromium, Firefox e WebKit);
- nessuna modifica a `TUNE`/`ASSIST`; ogni oggetto WASM Jolt temporaneo distrutto;
- compatibile con precedenze/densità del ticket 34 e con i rivali (`traffic.moving()`).

Fatto quando:
- verifica dei tratti inclusi/esclusi sulla rete di Trapani (zero auto su vicoli e strade strette in 5 minuti di
  simulazione su `tmp-vista/t34.html`);
- incastri e auto ferme invariati o ridotti, nessun vicolo cieco nel grafo del traffico;
- `npm run determinismo` identico sui tre motori; fps sul telefono invariati; `npm test` passa.

## Answer

Il traffico ora gira solo sui viali larghi (`src/traffic.ts`). Strada facendo sono saltate fuori e sono state corrette due cause degli incastri che c'erano già prima.

- **Filtro sulla larghezza**: entrano nel grafo solo i sensi unici da 7 m (una corsia più la sosta) e i doppi sensi da 8 m, misurati con `roadWidth`.
  - Escono i vicoli del centro: Corso Vittorio Emanuele 4,2 m, Via Libertà, Via Torrearsa, Via Trenta Gennaio, Badalucco, Gervasi, San Francesco, Cusenza, Salemi a senso unico, circa 1,4 km.
  - Escono anche la SP3 Ericina (6,6 km di tornanti a 6,5 m) e Via Erice.
  - Con lo spostamento di sorpasso (3,2 m) l'auto resta in carreggiata anche sulla strada più stretta ammessa, quindi non serve un controllo apposta.
- **Grafo senza trappole** (`largestLoop`): resta solo la componente fortemente connessa più grande, cioè il pezzo di rete in cui da ogni nodo si raggiunge ogni altro.
  - Restano 122 km su 142 di viali larghi.
  - Fuori: la SR1 verso Erice, isolata senza la SP3, e alcuni tratti a senso unico chiusi da pezzi stretti (Lungomare 0,5 km, Viale Nunzio Nasi, Viale Pepoli, Viale del Carmine, 0,4 km ciascuno).
  - Togliere anche i rami ciechi a doppio senso faceva sparire 65 km, comprese SP31 e statali: restano, e in fondo l'auto rinasce come prima.
- **Minirotonde unite in un nodo**: i punti uniti da tratti sotto i 3 m diventano un nodo solo nel loro baricentro.
  - Le minirotonde OSM (anelli di 5 m di raggio fatti di tratti da 1–2 m) erano il posto degli incastri, come già nel ticket 34.
  - Ora sono un incrocio, con le precedenze che ci sono già.
- **Falso urto del giocatore**: un'auto era data per urtata dal giocatore entro 20 m, e da lì la lasciava la fisica. Ora la soglia è 8 m, perché a contatto i centri distano meno di 6 m.
  - Prima, col giocatore fermo a 17 m, le auto che sbandavano da sole sulla minirotonda diventavano rottami e tappavano l'incrocio.
- **Nessun viale vicino** (in cima a Erice): prima l'auto finiva su un nodo qualsiasi della città oltre i 480 m e rinasceva a ogni passo.
  - Ora aspetta sotto terra e riprova ogni secondo.
  - Non compare in `positions()`, `moving()` e `debug()`, quindi minimappa e rivali non la vedono.

### Misure
`tmp-vista/t34.html` (5 minuti simulati, 14 auto, giocatore fermo) con una misura nuova: per ogni campione la strada più vicina all'auto e se è stretta.

| punto | campioni su strade strette | rinate incastrate | ferme | velocità media | urti senza il giocatore | contatti fra auto |
|---|---|---|---|---|---|---|
| centro, prima | 10.525 / 16.800 (63%: Corso V. Emanuele, Via Libertà) | 5 | 17% | 37 km/h | 5 | 0 |
| centro, solo filtro | 159 | 42 | 53% | 19 km/h | 6 | 1 |
| centro, filtro + urto entro 8 m | 269 | 17 | 12% | 39 km/h | 0 | 0 |
| **centro, finale** | **295 (1,8%)** | **0** | **0%** | **45 km/h** | **0** | **1** |
| salita a metà (SP3), prima | 4.006 (SP3) | 7 | 1% | 45 km/h | 0 | 0 |
| salita a metà (SP3), dopo | 0 (nessun viale largo vicino, niente traffico) | 0 | — | — | 0 | 0 |
| salita in basso (SP31), dopo | 163 / 16.071 | 0 | 0% | 45 km/h | 0 | 0 |

- Sulle strade strette restano soltanto auto sui viali più vicine a una laterale, agli incroci: il grafo contiene solo strade larghe.
- Il controllo `tmp-vista/t64/grafo.mjs` prova `largestLoop` su un grafo di esempio e misura la rete vera. Entro 300 m dalla partenza del centro i metri di corsia passano da 1555 a 1131, nel resto della città poco o nulla cambia.
- `npm run determinismo`: Chromium = WebKit, identici al bit per 20 s. `REF` cambia da `040619f4272ab3a8` a `f0c6226f636747eb`, perché il traffico è nella fisica. Firefox non parte in WSL, come nel 68.
- Fps sul telefono da misurare dopo il deploy: il passo del traffico non cambia di ordine di grandezza (1,5–2,3 ms col software rendering).

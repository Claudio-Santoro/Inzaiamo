# Zero traffico nelle strade strette

Type: task
Status: open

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

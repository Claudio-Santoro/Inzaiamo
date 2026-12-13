# Macchine avversarie più veloci

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-13: macchine avversarie più veloci, al momento vanno troppo lente.

Oggi (`src/race.ts:20–23, 53–57, 210–215`):
- `SKILL` fissa la velocità massima base dei 5 rivali tra `43` e `47 m/s` (`155–169 km/h`) con aderenza laterale
  `10,5–12 m/s²`, mentre le 4 auto del giocatore (ticket 41) raggiungono `201–239 km/h` (`56–66 m/s`) e oltre
  `260 km/h` (`~73 m/s`) col boost/NOS;
- i rivali usano sempre la spec base di `createCar` (mai il boost), frenano in modo conservativo (`b = 8 m/s²`),
  fanno i tornanti a `5,5 m/s` (`20 km/h`), si accodano nei `40 m` prima di qualunque curva sotto i `16 m/s`
  (`race.ts:215, 236`), e quando sono davanti al giocatore l'elastico li rallenta fino all'`8%` a `200 m`
  (`race.ts:211`);
- `CATCH` (`+14 m/s`) si attiva solo quando sono indietro e solo sui rettilinei; inoltre il passo dei rivali non si
  adatta alla velocità dell'auto scelta dal giocatore (`Fuat`, `Porcedes`, `Masuki`, `Tanky`).

Da fare:
- **alzare il ritmo dei rivali** in `src/race.ts`:
  - aumentare le velocità massime in `SKILL` avvicinandole alle velocità reali di gara del giocatore (es. fascia
    `~54–62 m/s`, `195–223 km/h`, con differenze nette tra il 1° e il 5° rivale);
  - aumentare velocità in curva (`aLat`) e frenata (`b`) nel profilo del giro quanto la fisica reale di `car.ts` regge
    senza sottosterzo/uscite di strada, e alzare la velocità nei tornanti (`hairpin`) e rivedere la soglia `slow` così
    non inchiodino prima delle curve medie;
  - valutare `setSpec` / spinta (o uso credibile del boost sui rettilinei) così i rivali reggano il passo anche contro
    la `Porcedes` e quando il giocatore usa il NOS;
  - ritarare l'elastico: meno rallentamento quando i rivali sono davanti, recupero naturale (senza teletrasporti
    visibili) quando restano indietro;
- **stabilità ad alta velocità**: verificare che su tutti i percorsi di gara i rivali più veloci non vadano a muro,
  non si incastrino nei tornanti (es. Lungomare `−95, −635`) e non finiscano spesso fuori rotta (`off > 90`);
- provare sul banco `tmp-vista/gara.html` / `tmp-vista/gara.mjs` con giocatore veloce (con e senza boost, e con le
  diverse auto del garage).

Vincoli:
- **non modificare `TUNE`/`ASSIST` del giocatore** (se toccati, rimisurare con `node scripts/guida.mjs`);
- tutto nel passo fisso, deterministico (`npm run determinismo` identico tra Chromium, Firefox e WebKit);
- ogni oggetto WASM Jolt temporaneo distrutto; fps sul telefono invariati.

Fatto quando:
- confronto prima/dopo di tempi sul giro, velocità medie/massime e distacchi sul banco `tmp-vista/gara.mjs` (gara
  combattuta anche con boost e auto veloci, nessun incastramento nei tornanti);
- sensazione di sfida confermata dall'utente;
- `npm run determinismo` identico sui tre motori; `npm test` passa.

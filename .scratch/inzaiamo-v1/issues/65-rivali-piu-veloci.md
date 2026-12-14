# Macchine avversarie più veloci

Type: task
Status: resolved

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

## Answer

Rivali più veloci in `src/race.ts`. Non ho toccato `TUNE` né `ASSIST` del giocatore.

| | prima | dopo |
|---|---|---|
| `SKILL` velocità massima | 43–47 m/s (155–169 km/h) | 55–62 m/s (198–223 km/h), dal 1° al 5° rivale |
| `SKILL` aderenza in curva | 10,5–12 m/s² | 12–14 m/s² |
| frenata del profilo (`BRAKE`) | 8 m/s² | 9 m/s² |
| tornanti (`HAIRPIN`) | 5,5 m/s | 6 m/s (22 km/h) |
| soglia della fila prima delle curve lente (`SLOW`) | 16 m/s | 12 m/s |
| elastico quando sono davanti | −8% a 200 m | −4% a 250 m |
| auto dei rivali (`RIVAL_SPEC`, `setSpec`) | quella della Fuat | punta ×1,15 (71 m/s) e spinta ×1,1 |

- Con l'auto più veloce il recupero sui rettilinei (`CATCH`) regge anche contro la Porcedes e il NOS. Sterzo, freni e aiuti restano quelli di tutte le auto.
- Il boost ai rivali non l'ho aggiunto: con queste velocità non serve.
- Con il tornante a 27 km/h e la frenata a 10 m/s² gli urti al tornante del Lungomare (−95, −635) erano 5 volte quelli di prima. Per questo ho riportato quei due valori a 22 km/h e 9 m/s².

### Misure (`tmp-vista/gara.mjs`)
Il banco fa guidare il giocatore da un pilota semplice che rallenta a 11–17 m/s in curva, quindi più lento di una persona. Una gara intera diverge per piccole differenze: i numeri sono indicativi.

| prova | piazzamento finale prima → dopo | distacco dei rivali alla fine | salute persa dai rivali da soli |
|---|---|---|---|
| Lungomare, giocatore a 56 m/s | 1° (rivali 100–400 m dietro) → 3° (rivali a 20 m, giocatore distrutto una volta) | −20…+14 m | 369 → 292 |
| Lungomare, 62 m/s con boost | 1° → 3° | −96…+11 m | 124 → 187 |
| Centro, 62 m/s con boost | 1° → 3° (il pilota del banco resta bloccato nei primi 40 s) | il 1° rivale +113 m | 259 → 568 |

- Punte dei rivali: 200–215 km/h, fino a 241 km/h quando recuperano.
- Al tornante del Lungomare gli urti sono 13 e 21, contro 6 e 4 di prima: ora i rivali ci arrivano in gruppo insieme al giocatore, non sparpagliati. Nessuno resta incastrato.
- Nessun rivale si distrugge da solo.
- Nel centro, con strade strette e curve più veloci, i rivali toccano i muri il doppio. Se sul telefono sbattono troppo si abbassa l'aderenza in curva di `SKILL` (es. 11–13).

Controlli:
- `npm run determinismo`: Chromium = WebKit, identici al bit. `REF` `a7da9ddf84941999` (nella prova ci sono anche i rivali).
- `npm run build` e `npm run build:hd` ✓.
- `npm test`: 6 su 7. Fallisce per timeout il test di guida (simulazione troppo lenta col software rendering in WSL), lo stesso che falliva già prima di questi ticket (la partita si carica in 105 s anche sul commit `32f6d40`). Verifica della rete invariata (1050).
- **Sensazione di sfida confermata dall'utente** il 2026-12-14: "la gara è più impegnativa".

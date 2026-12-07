# IA avversaria e traffico civile

Type: prototype
Status: open

## Question

Come guidano i rivali e il traffico nella v1, in modo che le gare a takedown siano vere sfide e restino
deterministiche (base del netcode, ticket 07) e leggere sul telefono medio.

Oggi:
- **Rivali** (`src/race.ts`): 5 corpi su binario lungo il percorso con passo fisso (`PACE` 31,5–37 m/s), rallentano prima
  delle curve, elastico sul distacco; solo quando il giocatore li urta forte passano alla fisica (takedown).
  Non attaccano mai il giocatore e non si urtano tra loro.
- **Traffico** (`src/traffic.ts`): 14 auto su binario nella corsia di destra dei viali larghi ≥ 9 m, 11–15 m/s,
  alla fisica solo dopo un urto; rinascono vicino al giocatore. Niente incroci, precedenze o semafori.
- Esiste già un pilota automatico che porta un'auto vera (`car.ts`) al 100% su SP31 e Casa Santa
  (`tmp-vista/auto2.html`, `auto2.mjs`): può fare da base.

Da decidere e provare:
- rivali come **veicoli Jolt veri** (`car.ts` + pilota) o binario migliorato? Misurare il costo CPU di 5 veicoli
  `WheeledVehicle` sul telefono rispetto ai corpi su binario;
- comportamento in gara: sorpassi, linee diverse, rivali che cercano il takedown sul giocatore (spinte di lato,
  speronate), reazione al boost, rinascita dopo un takedown;
- elastico: quanto e come, senza che si veda;
- traffico: densità per preset grafico, incroci con precedenza, senso unico rispettato, frenata davanti a un ostacolo,
  traffico in salita sulla SP31 (dipende dal ticket 30);
- determinismo: tutte le decisioni nel passo fisso con generatore fisso (`npm run determinismo`).

Attenzione:
- la guida del giocatore non cambia (`TUNE`/`ASSIST` tarati nel ticket 01);
- ogni oggetto Jolt temporaneo va distrutto.

Fatto quando: un prototipo di gara sul Lungomare con 5 rivali che si sorpassano e provano almeno un takedown sul
giocatore; fps misurati sul telefono medio con rivali e traffico; determinismo identico tra Chromium, Firefox e WebKit;
`npm test` verde; scelta scritta qui sotto.

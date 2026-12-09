# Freno a mano che non funziona bene

Type: task
Status: resolved

## Question

Richiesta dell'utente del 2026-12-09: il freno a mano al momento non funziona bene.

Dove sta oggi:
- in `src/car.ts`: `ASSIST.drift`, `driftGrip`, `driftDecel`, `driftIn`, `driftOut` e `TUNE.maxHandBrakeTorque` (1500);
- l'input è in `src/input.ts` (tasto e pulsante touch).

Prima di toccare i valori, chiedi all'utente cosa non va. Le ipotesi da verificare:
- non fa girare l'auto abbastanza, oppure la fa girare troppo;
- frena troppo e uccide la velocità;
- la derapata non finisce quando lo si rilascia;
- su telefono il pulsante non risponde, o il tocco multiplo si perde.

Misura come nel ticket 31 con `node scripts/guida.mjs` (serve `npm run dev`). Aggiungi una prova "inversione col freno
a mano" (es. a 60 km/h: angolo di imbardata in 1 s e velocità persa) e confronta prima e dopo. L'obiettivo è il
riferimento del genere: entrare in derapata controllata, uscirne con poca perdita di velocità, senza testacoda.

Fatto quando:
- le misure prima/dopo sono scritte nel ticket;
- la guida senza freno a mano è invariata (stesse misure del ticket 31);
- il determinismo è identico;
- `npm test` è verde.

## Answer

Cosa non andava (utente, 2026-12-09, gioca da telefono): da piano il freno a mano non faceva nulla invece di bloccare
l'auto; in velocità l'auto scivolava sul terreno senza girare.

Cause, misurate con la nuova prova `frenomano` in `tests/guida.page.ts` (1 s senza gas, da 20 a 150 km/h):
- col freno a mano l'auto girava **meno** che con lo sterzo da solo: `ASSIST.drift` 0,85 *abbassava* il tetto di
  rotazione, e l'aderenza residua 0,035 lasciava la velocità quasi ferma nella sua direzione (scivolata dritta);
- da piano la logica "mantieni la velocità in derapata" (`driftSpeed`) teneva su l'auto: a 20 km/h perdeva 1 km/h in 1 s.

Il pulsante touch non era il problema: ogni dito è tracciato per `pointerId` con `setPointerCapture`.

Correzione in `src/car.ts` (`assist`), solo col freno a mano o mentre la derapata si spegne (`driftMix`):
- `drift` 0,85 → 1,5: moltiplica sia l'imbardata cercata sia il tetto di accelerazione laterale;
- `driftGrip` 0,035 → 0,075: la velocità segue il muso abbastanza da non finire in testacoda (scivolata ≤ 44°);
- `hbStop` 10 m/s², `hbStopV` 10 m/s: sotto i 36 km/h il freno a mano frena fino a fermare l'auto e taglia il gas.

Misure (rot = gradi di imbardata in 1 s con sterzo pieno; v = velocità sul terreno dopo 1 s):

| km/h | rot prima | rot dopo | solo sterzo | v prima | v dopo | scivolata dopo | solo freno a mano: v dopo 1 s prima → dopo |
|---|---|---|---|---|---|---|---|
| 20 | 55 | 47 (si ferma) | 64 | 17 | 0 | 25° | 19 → **0** (3,9 m) |
| 40 | 89 | 130 | 99 | 31* | 36 | 26° | 38 → 38 |
| 60 | 111 | 165 | 127 | 39* | 55 | 37° | 57 → 57 |
| 100 | 89 | 158 | 88 | 74* | 93 | 43° | 94 → 94 |
| 150 | 58 | 99 | 60 | 130* | 141 | 23° | 141 → 141 |

\* prima la velocità era letta lungo il muso (`speed()`), che in derapata la sottostima; dopo è quella sul terreno.

Derapata del ticket 01 (0,8 s freno a mano + sterzo): a 60 km/h rotazione 90° → 132°, a 90 km/h 75° → 133°,
scivolata massima 42/36° → 37/44°, riallineata in 0,20-0,23 s come prima.

Guida senza freno a mano: sterzo, colpetto, spinta e frenata identici al ticket 31. Determinismo: Chromium, Firefox e
WebKit identici al bit per 20 s; la prova usa il freno a mano, quindi `REF` in `prova.html` è aggiornato (con anche il
ticket 42: `bb632a242ff6b1e0`).

`npm test`: 4 verdi, 1 rosso (`accelera e sterza a destra`, timeout di `simTime`): fallisce identico anche con
`car.ts`/`carModel.ts`/`race.ts` riportati a HEAD, quindi non viene da qui (nel working tree c'erano modifiche non
committate a città ed edifici LiDAR).

## Comments

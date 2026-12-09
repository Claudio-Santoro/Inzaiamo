# Fuat troppo grande

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-09: la Panda (la Fuat) è troppo grande rispetto alla sua grandezza reale e alle altre
macchine del gioco.

Riferimento reale: la Panda 4x4 prima serie è lunga ~3,38 m, larga ~1,46 m e alta ~1,46 m, con passo 2,16 m.

Da misurare prima di cambiare:
- il bounding box del GLB `src/models/fuat.glb` nel gioco;
- le altre 3 auto;
- la berlinetta del traffico (`carModel.ts`);
- le auto in sosta (`city.ts`).

Attenzione: `GLASS_BOUNDS.fuat` (vetri), `cabinBox`, `dentCar` (zone dei danni), ruote e fari dipendono dalla scala.
Anche la forma fisica del veicolo in `TUNE` (half extents, posizione delle ruote, passo `ASSIST.L = 2,7`) è legata a lei.

Due strade possibili:
- scalare solo la grafica: la fisica resta tarata, ma auto e collisioni non coincidono più;
- scalare grafica e fisica: la guida va rimisurata (`node scripts/guida.mjs`).

Scegli dopo aver misurato e scrivi perché.

Fatto quando:
- tabella delle misure prima/dopo di tutte le auto contro i modelli reali;
- scatto della Fuat accanto alle altre;
- `npm test` è verde.

## Comments

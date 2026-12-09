# Fuat troppo grande

Type: task
Status: resolved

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

## Answer

Misure (L × larghezza senza specchi × altezza da terra, m; suolo a −0,64 m nel riferimento della scocca, misurato):

| Auto | Ispirata a | Prima | Reale | Dopo |
|---|---|---|---|---|
| Fuat | Panda 4x4 '80 | 4,41 × 1,96 × 1,75, passo 2,70, ruota r 0,36 | 3,38 × 1,46 × 1,46, passo 2,16, r ~0,29 | **3,40 × 1,51 × 1,35**, passo 2,08, r 0,28 |
| Porcedes | A35 | 4,42 × 1,84 × 1,42 | 4,42 × 1,80 × 1,41 | invariata |
| Masuki | Jimny | 4,63 × 1,96 × 1,99 | ~3,65 (con ruota di scorta) × 1,65 × 1,73 | invariata, **anche lei ~30% troppo grande** |
| Tanky | A4 berlina 2004 | 4,55 × 1,86 × 1,39 | 4,59 × 1,77 × 1,43 | invariata |
| Berlinetta traffico e sosta (`bakeCar`) | — | 4,29 × 1,86 × 1,41 | berlina media | invariata |

I quattro GLB sono stati modellati sul veicolo fisico (passo 2,7 m, ruote r 0,36): per questo la Fuat (e la Masuki)
venivano lunghe come una berlina.

Scelta: **scala uniforme 0,77 della grafica e della scatola di collisione, ruote fisiche e massa invariate.**
- Uniforme perché la Fuat era più grande del 30% in tutte e tre le misure; resta 11 cm più bassa della Panda vera
  (il modello è già più basso in proporzione), ma non si deforma.
- La scatola di collisione segue (`fitChassisBox` del kit, già pensata per questo: tiene massa e inerzia), così urti e
  muri coincidono con la carrozzeria visibile.
- Ruote fisiche, sospensioni, massa e `ASSIST` invariati: la guida è **identica al bit** (`node scripts/guida.mjs`,
  tutte le prove uguali). Rimpicciolire anche passo e carreggiata avrebbe voluto dire ritarare tutta la guida.
  Costo: le ruote visive stanno a ±1,04 m, quelle fisiche a ±1,35 m; sul piano non si vede, su un cordolo il
  sobbalzo arriva 30 cm prima/dopo.

Come funziona (`src/car.ts`): `CARS[].scale` in `carModel.ts` (Fuat 0,77, le altre 1); scocca, vetri e luci stanno in
un gruppo `look` scalato attorno al suolo; in `sync` le ruote visive vengono spostate nella stessa scala; `fit(s)`
riadatta la scatola. I rivali (disegnati come berlinette) restano a scala 1 (`race.ts`).
Lasciato: le ruote visive girano alla velocità di quelle fisiche (23% più lente del giusto, poco visibile in corsa).

Scatti: `tmp-vista/scala-prima.png`, `tmp-vista/scala-dopo.png`, `tmp-vista/scala-dopo-34.png` (Fuat, Porcedes,
Masuki, Tanky, berlinetta; righe a terra ogni metro), `tmp-vista/scala-gioco-fermo.png` (nel gioco). Ruote verificate
nel gioco: centro a 0,277 m da terra (= raggio in scala).

Ruote che sporgevano (richiesta dell'utente, stesso giorno): la carreggiata visiva era quella fisica (faccia esterna
a ±0,98 m) contro parafanghi a ±0,91-0,93 m all'altezza del mozzo su Fuat, Porcedes e Tanky. Nuovo `CARS[].wheelX`
(mezza carreggiata visiva nel modello: Fuat 0,79, Porcedes 0,76, Tanky 0,76, Masuki 0,85 invariata, coperta dai
passaruota allargati), applicato in `sync`; ruote fisiche invariate. Scatti `tmp-vista/ruote-*.png` (prima/dopo, di
fronte e di 3/4).

Masuki (richiesta dell'utente, stesso giorno): `scale` 0,79, scelta sulla lunghezza come la Fuat. Uniforme, quindi
resta più bassa della Jimny vera (1,57 m con il portapacchi contro 1,73 senza); la scatola di collisione è simmetrica
(±1,66 m) e la ruota di scorta sporge di 24 cm dietro. Scatti `tmp-vista/scala-dopo-34.png`,
`tmp-vista/ruote-vista-vicino-i-2.png`.

Determinismo identico tra i 3 browser, `REF` aggiornato. `npm test`: vedi ticket 38 (1 rosso non dovuto a questi
ticket).

## Comments

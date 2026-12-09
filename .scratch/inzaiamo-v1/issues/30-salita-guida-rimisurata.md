# Guida rimisurata in salita e discesa (SP31 → Erice)

Type: prototype
Status: claimed
Blocked by: 31

## Question

La guida è tarata in piano (ticket 01: `TUNE` e `ASSIST` in `src/car.ts`). Sulla SP31 ci sono pendenze del 10–15% e
tornanti a 180° (`docs/research/salita-erice.md`): come si comporta l'auto e cosa va ritoccato perché la salita sia
divertente come la città.

Oggi:
- terreno e strade alla quota vera (`salita.bin`, `terrain.ts`, `roadnet.ts`), `heightAt` passato al kit;
- `tests/salita.page.ts` controlla solo che l'auto non scenda sotto la superficie uscendo di strada;
- i piloti automatici arrivano in cima al 100% con salute 100 (`tmp-vista/auto2.mjs`).

Da misurare, con il banco `scripts/guida.mjs` (ticket 31) adattato alla salita e per tutte e
4 le auto:
- velocità massima e tempo 0–100 in salita al 6%, 10% e 15%; velocità in discesa e spazio di frenata;
- tornanti: raggio minimo, derapata col freno a mano, testacoda in discesa;
- stabilità: decollo sui dossi, rollio in curva con pendenza laterale, ribaltamenti;
- gli aiuti `ASSIST` (`aMax`, `grip`, `drift`) in pendenza: oggi lavorano sulla velocità orizzontale?
- tempo del giro SP31 contro il tempo atteso e contro i rivali (ticket 28).

Vincoli:
- in piano la guida deve restare identica: le misure del ticket 01 si ripetono e devono tornare uguali;
- il kit in `src/physics/` resta invariato: ritocchi solo in `car.ts`;
- determinismo (`npm run determinismo`) e `npm test` verdi.

Fatto quando: tabella delle misure prima e dopo per le 4 auto, eventuali ritocchi motivati dalle misure, guida in
piano invariata, prova sul telefono in salita.

## Comments

### Misure (7 dicembre 2026)

Le 4 auto hanno la stessa fisica (`TUNE`/`ASSIST` unici; cambiano solo corazza e suono): una misura vale per tutte.

**Banco su rampa** (`node scripts/guida.mjs '{"slope":0.1}'`, rampa a 1000 m di quota: sotto il livello del mare
`car.ts` considera l'auto in acqua). L'auto regge le pendenze: sterzo, colpetto e derapata uguali al piano (±1°,
±1 frame), gli aiuti lavorano già sulla velocità orizzontale e non hanno bisogno di ritocchi.

| pendenza | 0–100 | a 10 s (km/h) | frenata da 100 | sterzo al 90% a 150 km/h | derapata 60 km/h |
|---|---|---|---|---|---|
| −15% | 3,12 s | 225 | 35,2 m | 150 ms | 43°, riallineata 0,22 s |
| −10% | 3,28 s | 223 | 34,3 m | 150 ms | 43° |
| −6% | 3,40 s | 220 | 33,4 m | 167 ms | 42° |
| piano | 3,65 s | 216 | 32,3 m | 167 ms | 42° |
| +6% | 3,93 s | 210 | 31,2 m | 200 ms | 41° |
| +10% | 4,18 s | 206 | 30,4 m | 200 ms | 41° |
| +15% | 4,50 s | 198 | 29,5 m | 200 ms | 40° |

**Il problema era la strada, non l'auto.** Pilota automatico sulla SP31 (`tmp-vista/auto2.mjs`, ora anche `GIU=1`
discesa, `V=` velocità di punta in m/s, `PROFILO=1` profilo della strada, `AT=x,z` dettaglio): il profilo aveva
spigoli (312 punti con salto di pendenza oltre 3 punti in 4 m, fino a 20) e dossi su cui l'auto si staccava a 89 km/h.
All'incrocio con Via Sant'Anna la SP31 entrava all'8% con uno spigolo da 20 punti.

| giro SP31 (8,84 km) | prima | dopo |
|---|---|---|
| su, punta 61 km/h | 615 s, salute 100 | 616 s, salute 100, 2 urti |
| su, punta 108 km/h | 345 s; 22 urti > 8 g; in aria 1,9 s (0,40 di fila); rollio 6° | 346 s; 3–7 urti; in aria 0,1 s (0,08); rollio 4° |
| su, punta 160 km/h | 363 s, salute 41; in aria 17,5 s (1,15 di fila); 294 urti | 348 s, salute 39; in aria 7,3 s (0,58 di fila); 178 urti |
| giù, punta 61 km/h | 584 s, 0 urti | 583 s, 0 urti |
| giù, punta 108 km/h | — | 336 s, salute 100, 3 urti |
| profilo: spigoli > 3 punti / peggiore | 312 / 20 punti | 258 / 14,7 punti |

A 160 km/h il pilota automatico (guarda solo 30 m avanti) sbatte nei tornanti: salute e rollio di quel giro misurano
il pilota, non l'auto.

### Ritocchi

- `roadnet.ts`: raccordo verticale con raggio minimo `R_V` = 150 m (decollo sui dossi oltre ~138 km/h), insieme al
  limite del 18% a ogni passata (da solo riportava la SP31 al 31% all'incrocio Sant'Anna); dove una strada ripida entra
  in un incrocio piatto 150 m non ci sta e si stringe a 60 e 25 m. `salita.bin` rigenerato, difetti della rete 2304
  (limite 2500).
- `car.ts`: in volo gravità 2,5 (il kit 1,9) e beccheggio e rollio smorzati (`ASSIST.airLevel` 4/s): salti brevi, si
  atterra sulle ruote. In piano non interviene (scarto di un frame al più nel banco: 0–100 3,65 s invece di 3,63, per
  l'assestamento iniziale). Impronta di determinismo nuova `e9643b3172c6b38a`, uguale su Chromium, Firefox e WebKit.
- `scripts/verifica-rete.mjs`: `npm run salita` era rotto dal ticket 25 (lo stub del canvas non dava `getImageData`).

### Resta

- 3 incroci piatti su strada ripida (Sant'Anna 3313,−2336 e 3323,−2322; 2604,−424; 4419,−3197) danno ancora un
  colpo da 8–16 g a 70–95 km/h, senza danni. La correzione vera sono gli incroci inclinati: provata (minimi quadrati sul
  profilo naturale, ≤ 12%), toglie gli spigoli ma le bocche delle strade laterali restano orizzontali e il dislivello
  arriva a ~66 cm (gradini da 181 a 1362). Servono bocche con pendenza trasversale: lavoro del [ticket 33](33-incroci-inclinati.md).
- Pilota di Casa Santa fermo al 59% (inversione dentro l'incrocio a 2352,−263), uguale con la strada di prima: è il
  pilota con lo sterzo più rapido del ticket 31, non la strada.
- Tempo del giro contro i rivali: col ticket 28.
- Prova sul telefono in salita.

### Misure dopo i ticket 33, 37, 50 e 51 (9 dicembre 2026)

Piano (`node scripts/guida.mjs`): invariato. 0–100 in 3,65 s, 216 km/h a 10 s, frenata da 100 in 32,3 m.

| giro SP31 (tmp-vista/auto2.mjs) | 7 dicembre | 9 dicembre |
|---|---|---|
| su, punta 61 km/h | 616 s, salute 100, 2 urti | 615 s, salute 100, 0 urti |
| su, punta 108 km/h | 346 s; 3–7 urti; in aria 0,1 s; rollio 4° | 345 s, salute 100; 1 urto (8,9 g a Sant'Anna 3324,−2319, 72 km/h); in aria 0,0 s; rollio 8° |
| giù, punta 108 km/h | 336 s, salute 100, 3 urti | 335 s, salute 100; 1 urto (8,6 g a 2604,−422, 75 km/h); in aria 0,0 s; rollio 9° |
| Casa Santa | fermo al 59% | 100% in 227 s, salute 100, 2 urti |

- **Tempo atteso**: medaglie della cronoscalata (`src/main.ts`) a 23,9, 20,6 e 17,2 m/s di media, cioè 370, 429 e
  514 s sugli 8,84 km. Il pilota con punta a 108 km/h fa l'oro in 345 s; quello a 61 km/h non arriva al bronzo.
  Sulla SP31 non ci sono rivali (le gare con rivali sono Lungomare e centro).
- **Rollio**: 8–9° in curva a 100 km/h (prima 4°), nelle curve con pendenza laterale attorno a 3145,−2115. Senza
  ribaltamenti né danni.
- **Restano**: i 2 colpi sotto i 9 g (nessun danno) e la prova sul telefono in salita.

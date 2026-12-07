# Draw call in salita sotto le 100

Type: task
Status: resolved

## Question

In salita oggi ci sono circa 160 draw call contro un budget di 100 (ricerca 02).
Raggrupparle con `BatchedMesh` o per riquadro, senza perdere il frustum culling.
Fatto quando: ≤ 100 draw call in tutti i punti fissi, fps uguali o migliori.
Aspetta il commit della sessione sulla salita.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Answer

Implementato (2026-12-05) in `src/terrain.ts` e `src/city.ts` con **`BatchedMesh` + dimensionamento dei riquadri** per garantire ≤ 100 draw call sia su **WebGL2** (`WEBGL_multi_draw`) sia su **WebGPU** (dove `three/webgpu` fonde in una chiamata solo le istanze con la stessa geometria ed emette una chiamata per riquadro visibile distinto):

- **Terreno (`src/terrain.ts`):**
  - Riquadri da `640 m` (`CELL = 64`, prima `320 m`: da `539` a `142` celle, stessa identica impronta del DEM `1280 × 896` passi).
  - Tutte le 142 celle rade (`40 m`) in un unico `BatchedMesh` con `perObjectFrustumCulled = true` e `sortObjects = false`.
  - Celle fitte (`10 m`, entro `FINE_NEAR = 900 m`) in un secondo `BatchedMesh` a pool fisso (`FINE_POOL = 20` slot riusati con `setGeometryAt`, senza crescita illimitata di VRAM).
- **Città e salita (`src/city.ts`):**
  - `split()` → un singolo `BatchedMesh` per layer con frustum culling per riquadro (anche nella mappa d'ombra) e spegnimento per distanza in `cullCity()`:
    - strade in salita e scarpate (`H + soft`, `near = 1500 m`): riquadri `380 m` (prima 333 mesh);
    - marciapiedi e dettagli in piano (`near = 600 m`): riquadri `450 m` (prima 239 mesh);
    - edifici (`near = Infinity`, `castShadow = true`): riquadri `750 m` (prima 316 mesh, 78k tri totali su tutta la mappa).
  - `instances()` (lampioni, auto in sosta, cisterne sui tetti, palme) → un singolo `BatchedMesh` per tipologia (1 geometria condivisa = **1 draw call** sia su WebGL2 sia su WebGPU) con frustum culling per istanza e toggle per celle da `250 m` in `cullCity()` solo al cambio di visibilità.
  - `breakableProps()` (ticket 26) aggiornato per animare direttamente le matrici nel `BatchedMesh` dei lampioni (`setMatrixAt`).

### Misure sui 6 punti fissi (`tmp-vista/shot.mjs`, prima → dopo)

| Punto fisso | Prima (`shot.mjs`) | Dopo (`shot.mjs`, WebGL2) | WebGPU (stima `_mergedDrawCount`, main) | Tempo frame software (SwiftShader) |
|---|---|---|---|---|
| `01-fardella` | `403k` tri · `183` call | **`337k` tri · `22` call** (`-88%`) | **`49` call** | `11,0 → 3,4 ms` (`3,2×`) |
| `02-ligny` | `162k` tri · `16` call | **`156k` tri · `18` call** | **`15` call** | `1,7 → 2,2 ms` |
| `03-sp31-attacco` | `254k` tri · `161` call | **`268k` tri · `22` call** (`-86%`) | **`69` call** | `5,1 → 2,7 ms` (`1,9×`) |
| `04-sp31-tornanti` | `233k` tri · `150` call | **`235k` tri · `21` call** (`-86%`) | **`65` call** | `3,7 → 2,0 ms` (`1,8×`) |
| `05-porta-trapani` | `277k` tri · `178` call | **`289k` tri · `20` call** (`-89%`) | **`75` call** | — |
| `06-belvedere` | `266k` tri · `171` call | **`275k` tri · `20` call** (`-88%`) | **`78` call** | `4,1 → 2,0 ms` (`2,0×`) |

- **Confronto visivo:** `tmp-vista/t22-confronto.png` (tutte e 6 le inquadrature identiche prima/dopo).
- **Peso gzip (`npm run build`):** `+5,64 KB` JS gzip (`1240,37 → 1246,01 KB`, dovuto all'inclusione di `BatchedMesh` da `three.core.js`; `main` invariato a `11,96 KB`).
- **Test (`npm test`):** **5/5 verdi** (inclusi urto lampioni distruttibili e `difetti della rete: 2410` invariati). Da verificare gli fps HUD sul telefono medio dopo il deploy.

## Ripresa 2026-12-07 (22 bis): WebGPU di nuovo sotto 100 in città

Dopo le milestone M1–M5 della città realistica, su WebGPU a Ultra 10 dei 15 punti di `tmp-vista/citta-shot.mjs`
superavano 100 draw call (fino a `175` a Casa Santa). Prompt: `docs/prompt-ticket-22-drawcall-webgpu.md`.

- **Diagnosi** (`name` su ogni `BatchedMesh`, ripartizione per batch e per passaggio in `tmp-vista/perf.html`):
  - quasi tutto nel passaggio colore (ombra `4–15`); `three/webgpu` emette una chiamata per ogni geometria distinta visibile;
  - i batch a riquadri (`edifici`, `terreno-rado`, `strade-salita`, `dettagli-piano`, `muretti`) valevano fino a `45` chiamate ciascuno;
  - `fronti-negozi` ne valeva `21`, perché aveva 22 geometrie che differivano solo per la cella dell'atlante;
  - il multi-draw indiretto non c'è in three r187 (solo una funzione sperimentale di Chrome).
- **A. Riquadri contigui uniti** (`mergeContiguousCells` in `src/graphics.ts`):
  - nei batch a riquadri (una istanza per geometria, matrice identità) le chiamate contigue nel buffer diventano una;
  - riquadri inseriti per righe (z, poi x); culling per riquadro invariato (distanza, frustum, anche d'ombra); WebGL2 non toccato;
  - avvolge `_updateDrawParameters` (interno di three r187: ricontrollare a ogni aggiornamento).
- **B. Insegne e tende per sagoma** (`src/urbanProps.ts`): da 22 a 5 geometrie; la cella dell'atlante arriva per istanza nell'alfa del colore del `BatchedMesh` (materiale opaco, rgb = 1).

| Punto (Ultra, giorno) | WebGPU prima | dopo A | dopo A+B (colore + ombra) | WebGL2 | Triangoli |
|---|---|---|---|---|---|
| `01-fardella` | 150 | 93 | **77** (73 + 4) | 29 → 29 | 613k = |
| `02-centro-corso` | 90 | 76 | **60** (49 + 11) | 34 → 34 | 268k = |
| `03-villa-margherita` | 105 | 76 | **60** (55 + 5) | 28 → 28 | 547k = |
| `04-lungomare` | 120 | 79 | **64** (58 + 6) | 29 → 29 | 378k = |
| `05-porto` | 82 | 69 | **55** (50 + 5) | 27 → 27 | 298k = |
| `06-casa-santa` | 174 | 84 | **84** (80 + 4) | 32 → 32 | 601k = |
| `07-sp31-martogna` | 106 | 55 | **55** (49 + 6) | 26 → 26 | 532k = |
| `08-erice-borgo` | 130 | 64 | **64** (55 + 9) | 30 → 30 | 674k = |
| `09-fardella-semaforo` | 149 | 92 | **76** (72 + 4) | 30 → 30 | 570k = |
| `11-senatorio` | 139 | 98 | **82** (69 + 13) | 38 → 38 | 497k = |
| `12-purgatorio` | 76 | 66 | **54** (45 + 9) | 30 → 30 | 226k = |
| `13-mura-tramontana` | 77 | 65 | **52** (48 + 4) | 26 → 26 | 247k = |
| `14-san-lorenzo` | 98 | 76 | **62** (51 + 11) | 37 → 37 | 250k = |
| `15-agostino` | 128 | 88 | **72** (62 + 10) | 35 → 35 | 425k = |
| `10-balio` | 139 | 65 | **65** (56 + 9) | 32 → 32 | 743k = |

Sera bagnata: +0..+2 su WebGPU, stesso massimo (`85`). I valori "prima" includono il passaggio d'ombra, che il banco
non contava (vedi sotto). WebGL2 a Low invariato (`25–32`, triangoli uguali).

- **Verifiche:**
  - unione controllata a ogni frame nel banco: stessi intervalli di vertici e stesse istanze, 0 errori su 30 misure;
  - scatti `tmp-vista/citta-realistica/t22b/prima` e `dopo` **identici al pixel** (30/30, WebGL2: lo stesso ordine dei riquadri e lo stesso shader valgono su entrambi i backend);
  - CPU: gioco vero su WebGPU `362 → 362` frame in 6 s, unione sotto 0,14 ms/frame; tempi per punto di `perf.mjs` nel rumore di SwiftShader, senza tendenza;
  - `npm run build` OK (`+0,53 KB` JS gzip), `npm test` 5/5 (difetti `2307`), determinismo `0f7bd86d20c3c653`.
- **Banco:**
  - `perf.html` e `citta-vista.html` ora avanzano `nodeFrame` a ogni render (con `r.render` a mano la mappa d'ombra si disegnava solo al primo, quindi non si contava e gli scatti avevano ombre vecchie);
  - negli scatti il tempo dei nodi è fermo, così nuvole, mare e vento coincidono fra due serie;
  - script: `tmp-vista/t22b-measure.sh` e `perf-runs.mjs` (simulazione delle unioni).
  - Gli scatti WebGPU non si possono fare con SwiftShader (`Instance dropped in popErrorScope`).
- **Da fare:** fps HUD sul telefono medio dopo il deploy.

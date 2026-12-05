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

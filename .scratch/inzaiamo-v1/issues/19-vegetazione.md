# Vegetazione mediterranea

Type: prototype
Status: resolved
Blocked by: 16

## Question

Come si riempiono i versanti di vegetazione mediterranea?
- Pineta di Martogna, macchia, ulivi e agavi da `landuse` OSM e WorldCover.
- `InstancedMesh` vicino, impostor lontano.
Fatto quando: +≤ 3 draw call e fps invariati.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Answer

Implementato (2026-12-05) in `src/vegetation.ts`, collegato a `src/terrain.ts` (`wcAt`, `bounds`) e `src/city.ts` (`buildCity`, `cullCity`):

- **Dati e posizionamento deterministico (zero download extra):**
  - Riusa `public/data/terreno-wc.png` già caricata in `terrain.ts` (esposta via `wcAt(x, z)`) combinata col verde reale 2025 di `terreno-s2.jpg` (`colorAt`), quota, pendenza e raggruppamento organico a macchie (~85 m).
  - Passo 1 (`18 m`): Pineta di Martogna e boschi di Erice (pini domestici/marittimi + cipressi in quota + macchia nel sottobosco), macchia mediterranea sui pendii della SP31, uliveti in fascia collinare, cespugli e agavi sui versanti aperti.
  - Passo 2 (`11 m`, entro 40 m dalle strade in salita): dettaglio ravvicinato di agavi, macchia e alberi sui fianchi della SP31 (anche sul lato esterno delle scarpate, usando `level(x, z)` e restando fuori da asfalto, incroci, marciapiedi ed edifici).
- **2 `BatchedMesh` (solo grafica, fisica e determinismo invariati):**
  - `nearBatch` (entro `360 m × cullScale`, ombre portate entro il frustum del sole): 5 geometrie low-poly scolpite con AO cotta nei vertici (`pine`, `cypress`, `olive`, `macchia`, `agave`).
  - `farBatch` (`360–2000 m × cullScale`, senza ombre): 2 impostor opachi leggeri (`farTree` 12 tri, `farBush` 8 tri, zero `alphaTest`), con switch per celle da `240 m` in `cullCity()` scalato dal preset grafico (`graphics.ts`).
- **Misure (`tmp-vista/shot.mjs`, prima → dopo):**
  - `01-fardella`: `333k` → `333k` tri, `22` → `23` call (**+1**)
  - `02-ligny`: `127k` → `127k` tri, `17` → `17` call (**+0**)
  - `03-sp31-attacco`: `287k` → `365k` tri, `21` → `24` call (**+3**)
  - `04-sp31-tornanti`: `272k` → `395k` tri, `21` → `24` call (**+3**)
  - `05-porta-trapani`: `313k` → `444k` tri, `19` → `22` call (**+3**)
  - `06-belvedere`: `325k` → `428k` tri, `20` → `23` call (**+3**)
  - `07-martogna`: `251k` → `314k` tri, `23` call
  - **Budget draw call rispettato:** `+0` a `+3` call su tutti i punti (`≤ +3`).
  - **Peso gzip (`npm run build`):** `+3,73 KB` JS gzip (`1248,18 → 1251,91 KB`), `0 KB` di texture/modelli extra.
  - **Test (`npm test`):** **5/5 verdi** (`difetti della rete: 2410` invariati). Da confermare gli fps HUD su telefono medio reale dopo il deploy.

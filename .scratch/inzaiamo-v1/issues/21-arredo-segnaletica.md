# Arredo e segnaletica italiana

Type: task
Status: resolved

## Question

Cartelli italiani (SVG da Commons, art. 5 L. 633/1941), strisce, guardrail sulle provinciali e decal in un atlante.
Fatto quando: le draw call restano invariate.
Aspetta il commit della sessione sulla salita (`streets.ts`).

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Answer

Implementato (2026-12-05) in `src/signage.ts`, collegato a `src/streets.ts` e `src/city.ts`:

- **Atlante segnaletica italiana (0 KB di immagini extra, pubblico dominio art. 5 L. 633/1941):**
  - `src/signage.ts` disegna un atlante vettoriale `1024×1024` (`4×4` celle) su `CanvasTexture` (con fallback sicuro in Node) fedele alle figure del Codice della Strada italiano (D.P.R. 495/1992): cella `(0,0)` grigio acciaio per pali/lampioni/retro, Limite 50, Limite 30, Divieto di accesso, STOP, Dare precedenza, Curva pericolosa destra/sinistra, Doppia curva/tornanti, Attraversamento pedonale (triangolo e quadrato blu), Senso unico, Delineatore di curva stretta `>>>`, Inizio centro abitato `ERICE m 751 s.l.m.`, `TRAPANI`, Indicazione `ERICE ↑ SP 31`.
  - Sagome 3D reali opache (disco 12 lati, triangolo equilatero, ottagono, quadrato/rettangolo) senza `alphaTest`; materiale TSL condiviso (`createStreetHardwareMaterial`) con pali metallici (`roughness 0.60, metalness 0.48`) e facce cartelli retroriflettenti di sera (`emissiveNode` pilotato da `nightMix`).
  - **Condivisione `BatchedMesh` con i lampioni:** lampioni (con `breakableProps` invariato) e cartelli stradali vivono nello stesso `BatchedMesh` (`+0` draw call).
- **Guardrail metallici W-beam sulla SP31 (+0 draw call):**
  - `streets.ts` espone `guardSpans` dai tratti di banchina delle provinciali/regionali in salita; `buildGuardrails` in `src/signage.ts` genera lama W-beam 3D (faccia strada, cresta superiore, retro valle), paletti ogni `4 m` e catadiottri rifrangenti bianchi/rossi ogni `12 m` sui soli tratti esposti a valle (`terrain.H < roadY - 0.85`).
  - Uniti alla sola mesh grafica `H.pos + soft.pos` dopo `terrain.fit` e `hillSolid`: `+0` draw call, fisica, `salita.bin` e determinismo invariati al bit.
- **Segnaletica orizzontale:** linee trasversali di arresto (`0,45 m`) prima delle strisce pedonali sugli incroci urbani in pianura (`streets.ts`, `CAT.paint`, `+0` draw call).
- **Piazzamento deterministico (`placeItalianSigns`):** delineatori `>>>` sull'arco esterno delle curve strette/tornanti della SP31 (rilevate su corda `±22 m`), triangoli di pericolo curva in preavviso, `ERICE SP 31` all'attacco SP31 e `ERICE m 751` a Porta Trapani, limiti 50/30, pedoni blu, STOP/precedenza e sensi unici in città, sempre fuori dall'asfalto (`drive.all`) e distanziati dai lampioni (`≥ 3,5 m`).
- **Misure (`tmp-vista/shot.mjs`, prima → dopo):**
  - `01-fardella`: `333k` → `335k` tri, `23` → **`23` call (+0)**
  - `02-ligny`: `154k` → `154k` tri, `16` → **`16` call (+0)**
  - `03-sp31-attacco`: `331k` → `339k` tri, `25` → **`25` call (+0)**
  - `04-sp31-tornanti`: `378k` → `390k` tri, `24` → **`24` call (+0)**
  - `05-porta-trapani`: `417k` → `430k` tri, `23` → **`23` call (+0)**
  - `06-belvedere`: `426k` → `441k` tri, `23` → **`23` call (+0)**
  - **Peso gzip (`npm run build`):** `+4,99 KB` JS gzip (`1253,85 → 1258,84 KB`), `0 KB` immagini extra.
  - **Test (`npm test`):** **5/5 verdi** (`difetti della rete: 2410` invariati, lampioni abbattibili e `salita.bin` intatti).

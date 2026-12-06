# Prompt — Ticket 22 bis: draw call WebGPU di nuovo sotto 100 in città

Bentornato. Rispondi in italiano e segui `CLAUDE.md`. Lavora in due fasi e **fermati per una mia conferma alla fine di ciascuna**.

## Contesto
- Il ticket 22 (`.scratch/inzaiamo-v1/issues/22-draw-call-salita.md`) è **risolto dal 2026-12-05**: terreno e città in `BatchedMesh`, con 15–78 draw call WebGPU sui 6 punti fissi in salita. La nota "in salita circa 160 draw call" nella mappa è vecchia.
- Le milestone M1–M5 della città realistica (commit `46a12a6`, `b4eaee8`, `fd1241a`) hanno aggiunto arredo urbano, insegne, vegetazione, prati e landmark. Su WebGPU, a preset **Ultra**, in città il budget di 100 è di nuovo superato (WebGL2 resta a 24–34 grazie a `WEBGL_multi_draw`):

| Punto (`tmp-vista/perf.mjs`) | WebGPU | WebGL2 | Triangoli |
|---|---|---|---|
| `01-fardella` | **144** | 26 | 547k |
| `11-senatorio` | **124** | 28 | 468k |
| `04-lungomare` | **112** | 26 | 307k |
| `03-villa-margherita` | 98 | 25 | 451k |
| `07-sp31-martogna` | 99 | 24 | 513k |
| `02-centro-corso` | 77 | 31 | 234k |

- Ripartizione WebGPU a `01-fardella` (`BREAK=1 node tmp-vista/perf.mjs 0 ultra 01-fardella`): le chiavi sono `tipo:materiale:maxInstanceCount[:ombra]`, il numero è la quantità di draw call. Le attribuzioni tra parentesi sono ipotesi da verificare.
  - `92i:ombra` 38 (edifici, `split(..., Infinity, true, 600)` in `src/city.ts`: un riquadro = una geometria = una chiamata, sia nel passaggio colore sia in quello d'ombra);
  - `5074i` 21 e `13468i` 12 (batch di `src/urbanProps.ts`);
  - `142i` 21 (terreno rado, `src/terrain.ts`);
  - `91i` 14 e `172i` 12 (strade in salita e dettagli in piano, `split()` da 380 e 450 m);
  - vegetazione `47966i:ombra` 4 e impostor `43669i` 2; il resto 1–6 ciascuno.
- Regola nota: su WebGPU `three/webgpu` fonde in una chiamata solo le istanze **consecutive con la stessa geometria**. Ogni geometria distinta visibile di un `BatchedMesh` costa una chiamata, e un'altra nel passaggio d'ombra se `castShadow`. Helper esistenti: `cullCells` in `src/graphics.ts` e `cullCity(p, scale, camera)` in `src/city.ts`, chiamata subito prima del render. Regola: `perObjectFrustumCulled = castShadow`.

## Fase 1 — Misura e piano
1. Rileggi `CLAUDE.md`, il ticket 22, la sezione 6 di `docs/prompt-citta-realistica.md` (parte "Ottimizzazione preset Ultra"), `src/graphics.ts`, `split()` e `instances()` in `src/city.ts`, `src/urbanProps.ts`, `src/terrain.ts` e `src/vegetation.ts`.
2. Identifica con certezza ogni voce della ripartizione: aggiungi un `name` ai `BatchedMesh` e stampalo in `__breakdown` di `tmp-vista/perf.html`. Misura tutti i punti di `tmp-vista/citta-shot.mjs` (01–15, giorno e `Sera bagnata`) su WebGPU e su WebGL2, separando le chiamate del passaggio colore da quelle d'ombra.
3. Proponimi un piano con il risparmio stimato per ogni intervento. Piste da valutare, non da applicare alla cieca:
   - riquadri degli edifici più grandi, oppure riquadri lontani fusi in un'unica geometria (meno geometrie distinte), senza perdere il frustum culling per riquadro;
   - mappa d'ombra: escludere dal passaggio d'ombra i riquadri fuori dal volume della luce (`shadowRange 95`), oppure usare un batch d'ombra separato con poche geometrie;
   - arredo di `urbanProps`: ridurre le geometrie distinte (atlante o varianti nel vertice, per esempio con colore o UV al posto di mesh diverse) e controllare che le istanze restino ordinate per geometria dentro ogni cella;
   - terreno: celle rade lontane fuse per anello di distanza;
   - verificare se `three` r187 su WebGPU può usare il multi-draw indiretto e se esiste un'alternativa portabile (non funzioni sperimentali di Chrome).

## Fase 2 — Interventi
- **Obiettivo:** ≤ 100 draw call WebGPU su tutti i punti fissi a Ultra, WebGL2 invariato o minore, fps uguali o migliori.
- **Vietato** ridurre la qualità: niente modifiche a `PRESETS` in `src/graphics.ts`, nessuna distanza di vista, densità, LOD, ombra o effetto in meno. Gli scatti prima/dopo (`node tmp-vista/citta-shot.mjs tmp-vista/citta-realistica/t22b`, confronto con `tmp-vista/imgdiff.mjs`) devono essere identici, salvo nuvole, mare e vento animati.
- Per ogni intervento: draw call WebGPU e WebGL2, triangoli e tempo CPU prima/dopo per punto (`tmp-vista/perf.mjs`), poi il profilo CPU del gioco vero (`tmp-vista/perf-game.mjs`): il culling non deve costare più di quanto fa risparmiare.
- Note sul banco: SwiftShader su WebGPU perde il device dopo il primo punto (`createBuffer`), quindi misura i punti WebGPU uno alla volta. I tempi GPU emulati valgono solo come confronto.

## Vincoli comuni
- Mobile-first: controlla anche il preset `low` su WebGL2; non deve peggiorare.
- Fisica e guida non si toccano: `npm run determinismo` deve restare identico al bit (`0f7bd86d20c3c653`).
- Grafica scalata solo tramite `src/graphics.ts`; oggetti WASM temporanei di Jolt sempre distrutti.
- Niente commit né deploy senza mia conferma.

## Fatto quando
`npm run build` OK, `npm test` verde (Chromium in `~/.cache/ms-playwright/chromium-1228`), `npm run determinismo` identico, tabella draw call (WebGPU colore + ombra, WebGL2), triangoli e tempi prima/dopo per tutti i punti fissi, scatti identici in `tmp-vista/citta-realistica/t22b/`. Aggiorna il ticket 22 nella mappa (togliendo la nota sulle 160 draw call in salita) e la sezione 6 di `docs/prompt-citta-realistica.md`.

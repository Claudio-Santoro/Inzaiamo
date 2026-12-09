# Grafica delle auto: giocabili, rivali, traffico e sosta

Type: task
Status: open
Blocked by: 42

## Question

Richiesta dell'utente del 2026-12-09: le macchine vanno migliorate graficamente, sia quelle principali sia quelle nel
gioco (traffico, rivali, sosta).

Oggi:
- le 4 giocabili sono GLB da Blender/Meshy (ticket 23), ≤ 13,3k triangoli e ≤ 1 MB ciascuna;
- traffico e sosta usano una berlinetta procedurale estrusa (`carModel.ts`) e un `BatchedMesh` a tinta unita
  (`city.ts`, `PARKED`).

Da fare:
1. confronto con foto dei modelli ispiratori, solo come riferimento (niente marchi, memoria "auto del gioco"):
   proporzioni, fari, vetri, gomme, dettagli;
2. per le giocabili: vernice con clearcoat e riflessi `reflectSky`, fari e luci posteriori emissive di sera,
   battistrada e cerchi, interni visibili dai vetri;
3. per il traffico: 3-4 sagome diverse (utilitaria, berlina, SUV, furgone) con LOD, nello stesso `BatchedMesh`
   (+0 draw call);
4. pipeline in Blender (`blender-*`, `glb-web-export`), sorgenti in `assets/master/`.

Budget:
- mobile-first;
- draw call invariate;
- triangoli del traffico misurati con `?misura`;
- fps sul telefono.

Fatto quando:
- scatti prima/dopo di giorno e di sera;
- pesi e triangoli misurati;
- `npm test` è verde.

## Comments

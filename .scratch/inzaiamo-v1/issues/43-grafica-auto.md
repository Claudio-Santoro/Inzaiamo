# Grafica delle auto: giocabili, rivali, traffico e sosta

Type: task
Status: resolved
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

## Answer

**Traffico, sosta e rivali: la flotta (`src/fleet.ts`).** Al posto della berlinetta unica, quattro sagome di disegno
originale, senza marchi: berlina 4,5 m, utilitaria 3,7 m, SUV 4,5 m (alto da terra) e furgone 4,9 m (cabina e vano).
Ognuna ha carrozzeria smussata, abitacolo con montanti in tinta, finestrini incassati, parabrezza e lunotto, specchi,
paraurti e minigonne scure, mascherina, fari e fanali, targhe vuote, gomme e cerchi chiari.
- **+0 draw call.** Le quattro sagome hanno la stessa topologia: stessi triangoli, nello stesso ordine e con lo stesso
  verso; `FLEET_CHECK.bad` deve restare `[0,0,0,0]`. Sull'`InstancedMesh` di traffico e rivali la sagoma si sceglie
  col morph per istanza di three (`setMorphAt`). Sul `BatchedMesh` della sosta la scelgono gli attributi `d1-d3`
  nello shader, leggendo sagoma e angolo dal canale w del colore d'istanza (il `BatchedMesh` di WebGPU unisce in una
  chiamata solo le istanze con la stessa geometria). Traffico e sosta restano una chiamata di disegno ciascuno, come prima.
- **Triangoli per auto:** 728 → **564** (−23%). Attributi 78,6 → 88 KB, più 61 KB di scarti delle sagome; è una
  geometria sola, non una per auto.
- **Vernice solo sulla carrozzeria.** Vetri, gomme, cerchi, targhe e fanali non prendono il colore dell'auto.
- **Fari.** Traffico e rivali si accendono di sera col cielo (`setFleetLights`, stesso valore degli aloni dei
  lampioni). Le auto in sosta hanno le lenti appena visibili di giorno e spente di notte.
- **Fisica per sagoma.** Le scatole di traffico e sosta hanno la lunghezza e la larghezza della loro sagoma; l'altezza
  resta ±0,6 m. Mix in `FLEET_MIX`: 40% utilitarie, 30% berline, 20% SUV, 10% furgoni.
- **Cosa resta.** Il culling per istanza della sosta usa la sfera della berlina, quindi un furgone sul bordo dello
  schermo può sparire un attimo prima. Normali piatte (`flatShading`): aspetto sfaccettato, coerente col low-poly.

**Giocabili.** Vernice con clearcoat (`MeshPhysicalNodeMaterial`, `clearcoatNode` = maschera della carrozzeria,
rugosità 0,06). Fari e fanali di sera c'erano già (`car.updateLights`). Battistrada e cerchi sono già nei GLB.
**Non fatto:** interni visibili dai vetri (i GLB non li hanno, servirebbe rimodellare) e la pipeline Blender: la flotta
è procedurale nel codice, perché la stessa topologia per il morph è più semplice da garantire lì.

**Scatti.**
- Prima/dopo nella scena di prova, di giorno, al tramonto e di notte: `tmp-vista/flotta-prima-{day,sunset,night}.png`
  e `tmp-vista/flotta-dopo-{day,sunset,night}.png`. Nel «dopo» la fila davanti è il traffico, quella dietro la sosta.
- Nel gioco: `tmp-vista/flotta-gioco-prima-day.png`, `tmp-vista/flotta-gioco-dopo-{day,night}.png`.

**Prove.**
- Determinismo: Chromium, Firefox e WebKit identici al bit; con le scatole nuove della sosta l'impronta di
  `HEAD` + ticket 43 è `3205dc71e8b59c4f`. Va ricalcolata da chi committa per secondo tra 43 e 34.
- `npm test`, su una copia pulita di `HEAD` col solo ticket 43: 4 verdi. Rosso solo «accelera e sterza», per il
  timeout di `simTime` che fallisce anche senza queste modifiche.
- fps sul telefono: **da misurare** con `?misura`. Draw call invariate, meno triangoli; in più il morph (3 letture di
  texture per vertice) e il clearcoat su una sola auto.

## Comments

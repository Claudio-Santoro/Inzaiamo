# Confronto generatori di città su Via Fardella

Type: prototype
Status: resolved
Blocked by: 03

## Question

Sulla stessa area di Via Fardella, quale tra OSM2World (CLI, MIT, texture CC0), Blosm free (Blender, GPL) e il generatore in codice di `src/city.ts` dà la città più riconoscibile restando nel budget di `docs/research/02-pipeline-citta.md` (triangoli, draw call, materiali)? Interessano soprattutto tetti, incroci e marciapiedi.
Serve Blender (ticket 03) per Blosm e Java 17 per OSM2World.

## Answer

**Resta il nostro `src/city.ts`; da OSM2World prendiamo gli alberi, non la pipeline. Blosm free scartato.** (2026-12-03; prototipo e griglia di viste sul branch `wayfinder/10-generatori-citta`)

Stesso riquadro OSM di Via Fardella, misure dopo `gltfpack -cc`:

| | Triangoli | Draw call | Materiali | Peso (gzip) | Generazione |
|---|---|---|---|---|---|
| `city.ts` (a runtime) | 15k | 3 | 3 | 29 KB di JSON | 0,17 s nel browser |
| Blosm free 2.8.2 (3Dsimple) | 13k | 1 | 1 | 56 KB | ~2 min in Blender, a mano |
| OSM2World (build 2026-11-11) | 132k | 28 | 24 + 50 texture | 2,3 MB | 63 s, 1 GB di RAM |

Budget (ricerca 02): città ≤ 40 draw call, chunk ≤ 30k triangoli. Tutti e tre ci stanno sulle draw call; OSM2World ha 9 volte i triangoli e 80 volte il peso, e le texture andrebbero ancora convertite in KTX2.

- **Tetti**: nessuno dei tre può fare meglio dei dati. Nel riquadro ci sono 0 `roof:shape` e 7 `building:levels` su 478 edifici, quindi tutti escono piatti ad altezza di default. OSM2World li colora (rosso), che è solo stile.
- **Incroci e marciapiedi**: nessuno dei tre li fa. Strade come nastri sovrapposti in tutti; OSM2World non disegna marciapiedi neanche con i 29 tag `sidewalk`. Resta il lavoro nostro (o osm2streets), come già previsto nella ricerca 02.
- **Riconoscibilità**: vince OSM2World solo per **gli alberi**, cioè il filare di Via Fardella (16 `tree_row`, 165 `tree`), e per le texture. Gli alberi si fanno in `city.ts` con un `InstancedMesh`, a costo di 1 draw call.
- **Blosm free** in 3Dsimple dà la stessa città del nostro codice, ma grigia e con un passaggio manuale in Blender: non aggiunge niente. La modalità 3Drealistic e i tetti più ricchi sono di Blosm Pro, già escluso.
- OSM2World resta utile come riferimento per l'arredo (lampioni, panchine, fermate) quando i dati OSM ci sono.

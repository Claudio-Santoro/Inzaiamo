# Edifici veri: altezze, stili, tetti

Type: prototype
Status: open
Blocked by: 13, 22

## Question

Come diamo agli edifici altezze e stili veri?
- Altezze dall'nDSM (DSM − DTM LiDAR) o da OSM arricchito (`building:levels`, `roof:shape` mappati a distanza con Mapillary e Panoramax).
- Stile per quartiere in `facades.ts`: centro storico di Trapani, Casa Santa, borgo di pietra di Erice.
- Tetti a falde con tegole a Erice.
Fatto quando: ≤ 30k triangoli per riquadro e silhouette riconoscibile dal belvedere.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

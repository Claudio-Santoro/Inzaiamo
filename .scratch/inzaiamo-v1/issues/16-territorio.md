# Territorio: copertura del suolo e dettaglio

Type: prototype
Status: open
Blocked by: 13

## Question

Come si colora e si dettaglia il terreno di Erice e di Martogna?
- La copertura del suolo (WorldCover o `landuse` OSM) sceglie le texture CC0 di dettaglio.
- Sentinel-2 dà la tinta da lontano.
- Rocce sulle scarpate.
- DTM LiDAR sulla costa, se la licenza lo permette.
Aspetta il commit della sessione sulla salita (`terrain.ts`).

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

# Landmark in Blender

Type: task
Status: open

## Question

Come si fanno i landmark che rendono le città riconoscibili?
Elenco: Castello di Venere, Torri del Balio, Real Duomo con il campanile, Porta Trapani, Torre di Ligny, Cattedrale di San Lorenzo, stazioni della funivia con le cabine animate, mulini delle saline.
- Modellati in Blender (MCP) guardando foto di riferimento (Commons, Mapillary, Panoramax), senza estrarre texture.
- ≤ 15k triangoli ciascuno, materiali dall'atlante del ticket 14.
- GLB con gltfpack, posizionati per ID OSM.
Vietate le Google 3D Tiles.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

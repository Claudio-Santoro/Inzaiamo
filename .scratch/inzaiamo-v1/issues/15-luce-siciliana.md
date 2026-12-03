# Luce e atmosfera siciliana

Type: prototype
Status: open

## Question

Quale combinazione di luce rende la luce di Trapani senza costare fps?
- LUT calda e AgX.
- AO cotto nei colori ai vertici.
- Ora del giorno, con il tramonto verso le Egadi.
- Bloom solo nel preset Alto.
Riparti da `sky.ts` e dalla ricerca 04.
Fatto quando: fps nel preset Medio invariati (±2).

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

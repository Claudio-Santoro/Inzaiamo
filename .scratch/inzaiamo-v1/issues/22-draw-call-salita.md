# Draw call in salita sotto le 100

Type: task
Status: open

## Question

In salita oggi ci sono circa 160 draw call contro un budget di 100 (ricerca 02).
Raggrupparle con `BatchedMesh` o per riquadro, senza perdere il frustum culling.
Fatto quando: ≤ 100 draw call in tutti i punti fissi, fps uguali o migliori.
Aspetta il commit della sessione sulla salita.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

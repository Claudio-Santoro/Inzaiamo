# Materiali PBR CC0 e pipeline KTX2

Type: prototype
Status: open

## Question

Quanto realismo danno texture PBR CC0 (ambientCG, Poly Haven) in un atlante KTX2?
- Materiali: asfalto con usura e chiazze, intonaco, tufo, pietra di Erice, basolato, cemento.
- Quanto costano in VRAM, peso e fps?
- Dove togliere `flatShading`?
Fatto quando: VRAM ≤ 64 MB, draw call invariate, peso ≤ +400 KB. Asfalto bagnato da materiale come nel ticket 04.
Tocca solo i materiali: può andare in parallelo alla sessione sulla salita.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

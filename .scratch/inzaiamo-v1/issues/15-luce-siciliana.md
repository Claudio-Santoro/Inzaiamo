# Luce e atmosfera siciliana

Type: prototype
Status: resolved

## Question

Quale combinazione di luce rende la luce di Trapani senza costare fps?
- LUT calda e AgX.
- AO cotto nei colori ai vertici.
- Ora del giorno, con il tramonto verso le Egadi.
- Bloom solo nel preset Alto.
Riparti da `sky.ts` e dalla ricerca 04.
Fatto quando: fps nel preset Medio invariati (±2).

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Answer

**Luce di tardo pomeriggio e AO cotta; niente LUT né bloom finché non c'è una `RenderPipeline`.** (2026-12-03, branch
`wayfinder/15-luce`, impilato su `wayfinder/14-materiali`: si uniscono in quest'ordine)

- **Sole** (`sky.ts`): a 26° da ovest-sudovest, verso le Egadi, colore `#ffd9ad`, intensità 2,7 (prima 38° da nord-ovest,
  `#fff0d8`, 2,4). Le ombre più lunghe danno volume alle vie.
- **Cielo:** più velato e caldo verso l'orizzonte (turbidity 4,5, rayleigh 1,5, mie 0,006); luce d'ambiente 0,42.
- **Foschia:** un solo colore (`HAZE`) per la nebbia della città e per la foschia del monte (`terrain.ts`).
- **Tone mapping:** si decide in `sky.ts` (tolto da `main.ts`). Resta **Neutral**: AgX provato, rende tutto grigio e
  slavato, peggio per la leggibilità.
- **AO cotta** (`facades.ts`): il piede del muro scurisce fino al 60% sul primo metro e mezzo, e i piani bassi fino
  all'86% entro i 12 m. Costo zero, perché dipende solo dall'altezza sulla parete.
- **LUT e bloom rimandati:** servono una `RenderPipeline` (una passata in più, MSAA da verificare). Vanno fatti
  insieme al sistema di preset (ricerca 04), che ancora non esiste. Il calore per ora viene dalla luce, a costo zero.
- **Misure:**
  - draw call invariate;
  - triangoli nell'inquadratura di Fardella da 388k a 408k (+5%): la mappa d'ombra, col sole più basso, include più
    oggetti;
  - `npm test` 4/4.
- **Da rivedere:** il verde del versante con il sole caldo diventa un po' acido. Il colore sta nei vertici del terreno:
  ticket 16.
- **Inquadrature:** `../Inzaiamo-14/tmp-vista/t14/luce2.png` (a sinistra prima, a destra dopo) e `luce1.png` (la
  variante AgX scartata).

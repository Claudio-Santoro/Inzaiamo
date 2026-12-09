# Negozi: nomi inventati e distribuzione credibile

Type: task
Status: open

## Question

Richieste dell'utente del 2026-12-09:
- nomi inventati per i negozi, le farmacie, ecc.;
- su una parte di Via Fardella (e forse altre vie) ci sono tante farmacie in fila, oppure molte zone vuote senza nulla.

Oggi (`src/urbanProps.ts`) c'è un atlante 1024×1024 a 4×4 celle con insegne generiche, una per tipo:
- BAR CAFFÈ, PANIFICIO, FARMACIA, TABACCHI, TRATTORIA, GELATERIA, BOUTIQUE, OTTICA;
- la scelta dell'insegna per vetrina è in `urbanProps.ts` e `facades.ts`.

Da fare:
1. **nomi**: per ogni tipo 3-4 varianti con un nome proprio inventato e plausibile a Trapani (es. "Bar Cuddureddu",
   "Panificio San Alberto", "Farmacia Lombardo"). Vanno controllati: niente nomi di attività reali di Trapani, niente
   marchi. La farmacia tiene la croce verde, che è un simbolo generico. Se le celle non bastano, l'atlante passa a più
   celle o a 2048, con il peso misurato;
2. **distribuzione**: capire la causa delle file di farmacie (probabilmente lo stesso indice ripetuto per seme o per
   lato) e dei tratti vuoti. Poi:
   - mai lo stesso tipo nei 3 negozi vicini;
   - farmacie rare (≤ 1 ogni ~150 m);
   - nessun tratto commerciale senza vetrine oltre ~40 m sulle vie principali;
   - dove OSM ha `shop=*` o `amenity=*`, usare quel tipo (senza il nome vero);
3. deterministico (seme fisso).

Fatto quando:
- scatti prima/dopo di Via Fardella nel tratto delle farmacie e in un tratto vuoto;
- draw call invariate;
- `npm test` è verde.

## Comments

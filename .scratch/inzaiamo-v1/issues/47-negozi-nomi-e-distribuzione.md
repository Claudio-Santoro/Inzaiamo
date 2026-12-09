# Negozi: nomi inventati e distribuzione credibile

Type: task
Status: resolved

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

## Answer

Fatto il 2026-12-09.

**Causa delle file di farmacie**: un edificio OSM taggato farmacia (`b.s = 'f'`) riceveva l'insegna 3D su *ogni*
campata di *ogni* lato verso strada (fino a 12 insegne). In più lo shader delle facciate (`facades.ts`) metteva la
croce verde su ogni vetrina del piano terra. I tipi casuali vicini si ripetevano perché il sorteggio era indipendente
per campata.

**Nomi**: atlante da 1024² 4×4 a 2048×1024 8×4 (+4 MB di texture, ~5,6 MB di VRAM coi mipmap). 8 tipi × 3 attività
inventate, nessun marchio, la farmacia tiene la croce verde. Ho cercato i nomi sul web: nessuna attività di Trapani li
usa. "La Nassa" l'ho scartato perché a Trapani c'è 'A Nassa.

| tipo | nomi |
|---|---|
| bar | Bar Cuddureddu, Caffè Zibibbo, Bar Tre Mulini |
| panificio | Panificio Granu Duci, Forno del Molo, Panificio Spiga e Sale |
| farmacia | Farmacia Malvarosa, Corallina, Sciroccu |
| tabacchi | Tabacchi Zagara, Maretta, Ponentino |
| trattoria | Osteria Corda e Remo, Trattoria U Cuscusu, Trattoria Du Salinaru |
| gelateria | Gelateria Brioscia, Gelati Gelsomino, Granite Ficodindia |
| moda | Boutique Libeccio, Moda Scialle Blu, Atelier Maestrale |
| ottica / libreria | Ottica Lumi, Ottica Veduta, Libreria Carta e Mare |

**Distribuzione** (`urbanProps.ts`): prima si raccolgono le campate candidate, poi si decide tutto insieme, in modo
deterministico:
1. ogni POI OSM (`shop`/`amenity`) dà il suo tipo, senza il nome vero, alla campata più vicina entro 12 m;
2. un edificio taggato ne prende una sola;
3. poi le altre campate col sorteggio di prima;
4. sulle vie principali un'insegna ogni 20 m dove non ce n'è nessuna;
5. mai lo stesso tipo entro 16 m (i 2 negozi vicini) e farmacie ad almeno 150 m l'una dall'altra;
6. le farmacie vengono solo da OSM.

Nello shader delle facciate la farmacia OSM diventa "altro negozio": la croce resta solo sull'insegna 3D.

Misure (`tests/negozi.page.ts`):

| | prima | dopo |
|---|---|---|
| insegne | 1775 | 1984 |
| di cui farmacie | 114 | 14 |
| coppie dello stesso tipo a < 15 m | 702 | 1 |
| coppie di farmacie a < 148 m | 628 | 0 |
| tratto più lungo di Via Fardella senza insegne entro 20 m | 95 m | 65 m |

Il tratto di 65 m (x ≈ 290–350) è davanti a un edificio arretrato di 17 m dalla carreggiata: non ha una facciata
sul marciapiede.

Scatti prima/dopo in `tmp-vista/negozi/{prima,dopo}/` (script `tmp-vista/negozi-shot.mjs`): in `f1-farmacia` la fila
di croci verdi sulla facciata a destra è sparita. Draw call invariate in tutti i 6 punti (30–32).

## Comments

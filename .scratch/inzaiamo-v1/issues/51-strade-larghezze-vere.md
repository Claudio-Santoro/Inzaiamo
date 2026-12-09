# Strade larghe come quelle vere e marciapiedi nelle zone nuove

Type: task
Status: open

## Question

Dal ticket 49 (diagnosi del 2026-12-09): le strade OSM ci sono tutte, ma non sono larghe come quelle vere.
- `scripts/fetch-osm.mjs`:
  - `MIN_W = 7`: 488 strade su 2503, soprattutto i vicoli del centro storico, diventano di 7 m;
  - `SIDE = 2` aggiunge 2 m di marciapiede per lato;
  - l'"arretramento facciate" spinge gli edifici OSM fino a quel bordo e toglie quelli che si riducono sotto il 40%.

  Nei vicoli di 3–5 m il corridoio tra le case diventa di 11 m.
- Le larghezze vengono dalla classe (`WIDTH`), non dai tag `lanes`, `width`, `oneway`:
  - Via Fardella (2 corsie, senso unico) 11 m;
  - Corso Mattarella (2 corsie, senso unico per carreggiata) 7 m;
  - Via Marsala (2 corsie) 7 m.

Da fare:
1. Larghezza da `width`, oppure da `lanes` × circa 3,25 m più la sosta; vicoli alla loro misura vera, guidabili con le
   auto del gioco (vedi la scala nel ticket 42).
2. Marciapiedi stretti o assenti nei vicoli, senza spingere via le facciate. Recuperare gli edifici tolti
   dall'arretramento.
3. Zona abitata (`builtUp` in `src/city.ts`): contare tutte le case del ticket 49 (`l` e `m`), non solo quelle a 110 m da
   Mattarella. Casa Santa avrà marciapiedi, lampioni e sosta.
4. Rifare `npm run osm`, `build-edifici-lidar.mjs --impronte --ms …`, `npm run salita` e il riferimento del determinismo.
   Rimisurare la guida in salita (`node scripts/guida.mjs`, ticket 30).

Attenzione:
- cambia la rete in salita: coordinarsi coi ticket 30 e 50;
- traffico, percorsi delle gare e minimappa usano `data.roads`.

Fatto quando:
- tabella delle larghezze prima/dopo per le strade principali e alcuni vicoli del centro, contro OSM;
- scatti prima/dopo nel centro storico, su Fardella, Mattarella e Casa Santa;
- difetti della rete non in crescita, `salita.bin` aggiornato;
- `?misura` sul telefono non peggiora;
- `npm test` è verde.

## Comments

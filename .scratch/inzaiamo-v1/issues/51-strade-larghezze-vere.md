# Strade larghe come quelle vere e marciapiedi nelle zone nuove

Type: task
Status: resolved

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

### 2026-12-09: larghezze, verifica, piloti

Larghezze nei dati (`public/data/fardella.json`), per lunghezza di strada. Prima: classe con minimo 7 m. Dopo: `width`,
oppure corsie × 3,25 m + sosta; nel centro storico il corridoio vero fra le facciate OSM.

| Strada | Prima (m) | Dopo (m) |
|---|---|---|
| Via Giovanbattista Fardella (2 corsie, senso unico) | 11 | 10,5 |
| Corso Piersanti Mattarella (2 corsie per carreggiata) | 11 | 10,5 |
| Via Marsala | 11–12 | 10,5 |
| Via Virgilio (`width` 20 con i marciapiedi) | 11 / 20 | 10,5 |
| Via Torrearsa | 7 vicolo | 6 vicolo |
| Via Mura di Tramontana Ovest | 7 vicolo | 5,6 vicolo |
| Via Vito Carvini | 7 | 4 vicolo |
| Via Luigi Rabatà | 7 | 4,9 vicolo |
| Via Vittorio Emanuele | 7 | 4,4 vicolo |
| Via San Francesco d'Assisi | 7 | 5,2 vicolo |
| Via Pilazza | 7 | 4,4 vicolo |

Strade per larghezza: prima 2124 da 7–9 m, 146 da 9–11, 233 ≥ 11; dopo 592 < 5, 631 da 5–7, 1077 da 7–9, 191 da 9–11,
16 ≥ 11. Edifici: 18 980 → 19 197 (+217 recuperati, senza l'arretramento per i vicoli).

Verifica della rete: su HEAD 1801 difetti, con il ticket 1826. In più c'erano soprattutto ostacoli (236 → 299): erano
marciapiedi in salita, alle bocche degli incroci obliqui con strade larghe. Casa Santa ora è abitato e quindi ha i
marciapiedi. Entro 4 m dalla bocca il test dei lati ignorava le strade dell'incrocio (`ex`), così il marciapiede finiva
sulla loro carreggiata. In `src/streets.ts` ora il test guarda la loro carreggiata (`onRoad`). Dopo il fix i difetti
sono **1665** (ostacoli 188). `salita.bin` è rifatto e `RETE_MAX` è a 1700.

Determinismo: Chromium e Firefox identici al bit; REF in `prova.html` aggiornato a `1b8406b444fb43e9`.
Piloti (tmp-vista/auto2.mjs): SP31 al 100% in 615 s con salute 100 e 0 urti (prima 619 s, 7 urti); Casa Santa al
100% in 227 s con salute 100 e 2 urti (prima 195 s, 8 urti).
`npm test`: 4 su 5 verdi. "carica, disegna…" va in timeout a 10 fps (rendering software WSL), uguale su HEAD pulito.

Restano: gli scatti prima/dopo (centro storico, Fardella, Mattarella, Casa Santa) e `?misura` sul telefono.

## Answer

- **Larghezze**: da `width` (al più corsie e sosta), altrimenti corsie × 3,25 m, con 1 corsia sui sensi unici e 2 sui
  doppi sensi, più 2 m di sosta per lato. Esempi: Fardella e Mattarella 10,5 m (prima 11).
  Le provinciali e le regionali che salgono a Erice restano come prima.
- **Centro storico**: la strada sta nel corridoio vero fra le facciate OSM. Prima si toglie la sosta, poi il
  marciapiede; se non basta diventa un vicolo senza marciapiedi (`alley`), asfaltato da facciata a facciata, largo
  almeno 3 m. I vicoli passano da 7 m a 4–6 m e senza l'arretramento delle facciate tornano 217 edifici.
- **Abitato**: contano tutte le case del ticket 49. Casa Santa ha marciapiedi, lampioni e sosta.
  Traffico e percorsi di gara usano la marca `v` (viale) invece della larghezza.
- **Rete**: in salita, alle bocche degli incroci, il controllo dei lati guarda la carreggiata delle strade
  dell'incrocio. Prima, agli incroci obliqui, il marciapiede ci finiva sopra. Difetti 1801 → 1665, `RETE_MAX` a 1700.
- **Guida**: piloti al 100% con salute 100, SP31 con 0 urti e Casa Santa con 2. Determinismo identico al bit, REF
  `1b8406b444fb43e9`.
- **Non fatti**: gli scatti prima/dopo e `?misura` sul telefono. Ticket chiuso su richiesta dell'utente il 2026-12-09
  (commit a663671, online su workers.dev).

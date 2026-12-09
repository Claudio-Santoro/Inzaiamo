# Semafori che si rompono come i pali

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-09: i semafori si comportano come i pali.

Oggi solo i lampioni sono rompibili (`breakableProps(lamps, ...)` in `city.ts`, ticket 26). I semafori di `signage.ts`
(da OSM `highway=traffic_signals` + incroci di Via Fardella) sono statici: prenderli è uno schianto.

Da fare:
- semafori (e, se viene naturale, i cartelli su palo) dentro lo stesso sistema dei lampioni del ticket 26:
  - urto nel passo fisso su griglia 20 m;
  - caduta lungo la direzione d'urto ruotando la matrice dell'istanza;
  - −8% di velocità, nessuna salute persa;
  - tornano su a fine gara o alla ripartenza;
- il semaforo a bandiera ha il braccio a sbalzo: deve cadere come un pezzo solo, con il perno alla base del palo.

Attenzione:
- i semafori e i cartelli stanno nello stesso `BatchedMesh` e materiale dei lampioni (+0 draw call): restano lì;
- la verifica della rete (`rete.page.ts`, voce "arredo").

Fatto quando:
- il determinismo è identico al bit su Chromium, Firefox e WebKit (`npm run determinismo`, nuovo `REF`);
- `npm test` è verde.

## Comments

# Semafori che si rompono come i pali

Type: task
Status: resolved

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

## Answer

Fatto il 2026-12-09: semafori e tutti i cartelli su palo (anche quelli a due pali) entrano in `breakableProps` con i
lampioni, stesso `BatchedMesh` e materiale (+0 draw call): urto nel passo fisso su griglia 20 m, caduta lungo la
direzione d'urto, −8% di velocità, nessuna salute persa, di nuovo in piedi con `resetProps`.

Il semaforo a bandiera cade come un pezzo solo col perno alla base. Se il braccio a sbalzo cade in avanti, si ferma
appoggiato sulla lanterna: l'angolo è `atan2(4,1, d)`, con d la sporgenza del braccio verso la caduta. Così non entra
nell'asfalto.

Determinismo identico al bit su Chromium, Firefox e WebKit (`REF` `8d9e00cd3859714d`, insieme al ticket 45). La verifica
della rete conta ancora 1665 difetti. `npm test` verde (7/7). Il primo test (gioco intero) andava in timeout in WSL
anche col codice di prima: a meno di 1 fps col preset automatico il tempo simulato non avanzava. Ora gira col preset
basso, perché verifica la fisica.

ponytail: i cartelli larghi (indicazioni a due pali) quando cadono di lato possono entrare per mezzo metro nel suolo;
solo il semaforo ha l'angolo di appoggio.

## Comments

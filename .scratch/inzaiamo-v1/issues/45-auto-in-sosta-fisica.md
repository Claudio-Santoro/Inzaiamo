# Auto in sosta che si spostano negli urti

Type: task
Status: resolved

## Question

Richiesta dell'utente del 2026-12-09: le macchine parcheggiate non devono restare ferme e bloccate quando ci si
scontra; la fisica va migliorata.

Oggi sono corpi statici nel compound della città (`city.ts`: "ponytail: auto in sosta statiche (sono muri), dinamiche
quando ci saranno i danni (ticket 05)"). I danni ormai ci sono.

Da fare:
- le auto in sosta restano statiche finché nessuno le tocca. Al contatto (rilevato nel passo fisso, come i pali del
  ticket 26) diventano corpi dinamici Jolt con massa da auto, spinti dall'urto;
- dopo qualche secondo fermi tornano "a dormire" (sleeping o di nuovo statici);
- l'urto contro un'auto in sosta costa meno salute di un muro e frena meno;
- tetto di corpi dinamici attivi contemporaneamente (es. 6) per la CPU su mobile;
- a fine gara o alla ripartenza tornano al loro posto;
- grafica: l'istanza del `BatchedMesh` segue il corpo, ed eventualmente si ammacca (`dentCar`?).

Attenzione:
- Jolt: ogni oggetto WASM temporaneo va distrutto (skill `jolt-driving`);
- netcode: tutto nel passo fisso.

Fatto quando:
- fps sul telefono con 6 auto spinte;
- il determinismo è identico (nuovo `REF`);
- `npm test` è verde.

## Answer

Fatto il 2026-12-09 (`parkedCars` in `src/city.ts`).

- Le 1670 auto in sosta non sono più un compound statico unico: ogni auto è un corpo statico Jolt creato con
  `mAllowDynamicOrKinematic` (massa 1000 kg, scatola della sua sagoma, posata a terra). Creazione: 16 ms.
- Nel passo fisso (griglia da 20 m, come i pali) quando il giocatore arriva a mezzo metro l'auto passa a dinamica
  (`SetObjectLayer` MOVING + `SetMotionType` Dynamic) e Jolt risolve l'urto vero: il giocatore (1200 kg) la spinge.
- Quando Jolt la mette a dormire torna statica dov'è. Al più 6 dinamiche insieme: la più vecchia si ferma lì.
- L'istanza del `BatchedMesh` segue il corpo (anche l'angolo nel colore d'istanza, che orienta le sagome).
- `resetProps` (fine gara, ripartenza, uscita) le rimette tutte al loro posto, statiche.
- Danni: meno di un muro senza toccare `car.ts`, perché il salto di velocità è circa la metà.

Misure (`tests/sosta.page.ts`, ora nello smoke test):

| | valore |
|---|---|
| urto a 60 km/h (16,7 m/s) | salto di velocità 8,7 m/s (un muro ≈ 16,7) |
| salute dopo l'urto | 92,6 (un muro frontale a 60 km/h ≈ 89) |
| velocità 50 ms dopo | 29 km/h |
| auto spostate | 2 (quella colpita va avanti 9,4 m e tocca la successiva) |
| dopo `resetProps` | 0 spostate, l'auto colpita al suo posto |
| 62 auto svegliate senza urto, 2 s | spostamento max 0,1 mm (nessuna esplosione fra auto vicine) |
| passo fisico (guida del determinismo) | 0,89 ms come prima |

Determinismo: identico al bit su Chromium, Firefox e WebKit, nuovo `REF` `8d9e00cd3859714d` (cambia per i corpi
singoli e per i semafori del ticket 44).

Non fatti: fps sul telefono con 6 auto spinte (l'utente era fuori: da misurare con `?misura`), ammaccature sulle auto
in sosta, rivali e traffico che le spostano (per loro restano muri).

## Comments

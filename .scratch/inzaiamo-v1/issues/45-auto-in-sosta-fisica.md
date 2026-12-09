# Auto in sosta che si spostano negli urti

Type: task
Status: open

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

## Comments

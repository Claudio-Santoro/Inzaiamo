# Partenza con countdown e auto schierate

Type: task
Status: resolved

## Question

Richiesta dell'utente del 2026-12-09: l'inizio della gara diventa un countdown con tutte le macchine in posizione, come
nelle gare vere.

Oggi (`src/race.ts`):
- c'è il portale di partenza (`startGate`), `RIVALS = 5` rivali e la classifica per metri;
- da verificare come e dove nascono le auto al via.

Da fare:
- **griglia di partenza**: giocatore + 5 rivali su file sfalsate (2 per fila, ~8 m tra le file), sul percorso dietro
  il portale, orientate lungo la strada, a quota `level()` (vale anche in salita);
- **countdown** 3-2-1-VIA nel HUD, con suono e vibrazione (`haptic` da `platform.ts`). Testo IT + EN in `i18n.ts`.
  Non va affidato solo al colore: servono numeri grandi (`DESIGN.md`, skill `impeccable`);
- durante il countdown le auto sono ferme. Se si accelera, il motore sale di giri ma l'auto non parte;
- valutare la partenza lanciata (boost se si dà gas al momento giusto), come nel genere;
- tutto nel passo fisso: il countdown conta passi, non millisecondi (determinismo e netcode);
- vale anche per le prove a tempo (`timetrial.ts`), lì senza rivali.

Fatto quando:
- scatto della griglia e video o descrizione del countdown;
- il determinismo è identico con la gara;
- `npm test` è verde.

## Answer

Fatto il 2026-12-09.

- **Griglia** (`race.ts`): 2 auto per fila, 8 m fra le file, la prima 6 m dietro il portale, ±1,7 m dal centro.
  Le auto sono orientate lungo il percorso, a quota `level()`. Il giocatore è in terza fila a destra; i rivali
  occupano le altre 5 caselle.
  Prova a tempo (`timetrial.ts`): auto ferma 10 m dietro il portale.
- **Quando parte**: scegliendo l'evento dal menu (`play`, armato al passo fisso successivo) o passando sotto il
  portale in guida libera. In entrambi i casi l'auto va in griglia, ferma. Prima la partenza era lanciata.
- **Countdown**: `COUNT = 180` passi fissi (3, 2, 1 da 60 passi), poi VIA. Il tempo e i giri contano dal VIA. Nel
  banner ci sono cifre enormi e "VIA!" / "GO!" per 50 passi (testo, non colore). A ogni cifra c'è un bip corto e la
  vibrazione `ui`; al VIA un bip lungo più acuto e la vibrazione `boost` (`audio.beep`, `haptic`).
- **Auto ferme**: durante il countdown l'input dell'auto diventa freno a mano. Il freno da fermo, nel kit, è la
  retromarcia: la prima prova andava indietro di 14 m in 2 s. L'audio legge il gas vero, quindi il motore sale di giri
  ma l'auto non parte. Anche i rivali restano al freno a mano.
- **Partenza perfetta**: se il gas è premuto solo nell'ultimo mezzo secondo (≤ 30 passi) prima del VIA, +30 di boost.
  Chi lo tiene da prima non prende niente.
- Tutto conta passi, non millisecondi.

Scatto della griglia: `tmp-vista/t40-griglia.png` (Lungomare: 5 rivali davanti e accanto, il "2" al centro).
Posizione del giocatore campionata durante il countdown: ferma al centimetro (gara e prova a tempo).

Determinismo: il copione passa sotto il portale, va in griglia, aspetta 3 s e riparte. Identico al bit su Chromium,
Firefox e WebKit, nuovo `REF` `8402ce6c4c45cca6`. A fine copione i rivali sono in gara a 120–154 km/h. `npm test`
verde (6/6).

Non fatti: video sul telefono; il messaggio "PARTENZA PERFETTA" è in `i18n.ts` ma non ancora mostrato (si vede solo il
boost che si riempie).

## Comments

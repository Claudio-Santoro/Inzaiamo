# Partenza con countdown e auto schierate

Type: task
Status: open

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

## Comments

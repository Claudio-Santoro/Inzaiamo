# Ogni auto con la sua velocità e la sua salute

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-09: ogni macchina deve avere le sue caratteristiche di velocità e salute.

Oggi (`src/carModel.ts` `CARS`) le auto si distinguono solo per `armor`:
- Fuat 1,0;
- Porcedes 1,12;
- Masuki 0,80;
- Tanky 0,85.

Fisica e aiuti sono uguali per tutte (`TUNE` e `ASSIST` in `car.ts`).

Da decidere con l'utente, partendo dai ruoli già scelti nel ticket 23:
- **Fuat**: bilanciata;
- **Porcedes**: la veloce, poca salute;
- **Masuki** e **Tanky**: lente, molta salute;
- statistiche per auto: velocità massima, accelerazione, salute massima, e forse peso e sterzo;
- mostrarle nel menu (ticket 25) con barre e numeri, non solo col colore.

Vincoli:
- la guida è tarata su misure (ticket 01 e 31): le differenze vanno messe come moltiplicatori su `TUNE`/`ASSIST` per
  auto, non toccando la base;
- rimisurare ogni auto con `node scripts/guida.mjs`;
- l'IA rivale (ticket 28) usa la stessa fisica: va controllato che i rivali restino competitivi.

Fatto quando:
- tabella delle misure per auto nel ticket;
- menu aggiornato IT + EN;
- il determinismo è identico;
- `npm test` è verde.

## Comments

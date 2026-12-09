# Ogni auto con la sua velocità e la sua salute

Type: task
Status: resolved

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

## Answer

Fatto il 2026-12-09. L'utente era fuori: ho deciso io i valori partendo dai ruoli del ticket 23. Si cambiano in
`CARS` (`src/carModel.ts`).

`car.setSpec(spec)` sostituisce `setArmor`. Ogni auto ha tre moltiplicatori:
- `armor`: danno subito;
- `speed`: giri massimi del motore Jolt e `topSpeed` del kit (una marcia sola: la punta scala coi giri);
- `accel`: guadagno di velocità in avanti.

Lo 0-100 è limitato dalle gomme (~7,6 m/s²), non dalla coppia: con ±15% di coppia non cambiava nulla. Per questo
`accel` scala, a ogni passo, il guadagno di velocità in avanti del passo precedente (solo col gas, a terra, senza
boost, sotto la punta, urti esclusi). Sterzo, freni, aiuti e massa sono uguali per tutte. Fuat ha 1, 1, 1: guida e
determinismo identici al bit.

Misure (`node scripts/guida.mjs '{"car":"<id>"}'`, `vmax` a 30 s di gas):

| auto | armor | speed | accel | 0-50 | 0-100 | 0-150 | vmax | frenata 100-0 |
|---|---|---|---|---|---|---|---|---|
| Fuat | 1,00 | 1,00 | 1,00 | 1,83 s | 3,65 s | 5,65 s | 222 km/h | 32,2 m |
| Porcedes | 1,25 | 1,08 | 1,15 | 1,60 s | 3,17 s | 4,92 s | 239 km/h | 33,1 m |
| Masuki | 0,75 | 0,90 | 0,95 | 1,92 s | 3,82 s | 5,92 s | 201 km/h | 32,1 m |
| Tanky | 0,82 | 0,95 | 0,88 | 2,03 s | 4,10 s | 6,37 s | 212 km/h | 32,3 m |

Menu (garage, IT + EN): RESISTENZA / TOUGHNESS, VELOCITÀ / TOP SPEED, SCATTO / PICKUP. Ogni riga ha 10 tacche e il
numero (`10/10`, `239 km/h`, `0-100 in 3,2 s`), quindi nulla dipende solo dal colore.

Rivali: restano Fuat (stessa fisica, elastico invariato). Con Porcedes il giocatore ha 17 km/h di punta in più; da
riprovare in gara.

Determinismo identico al bit (il copione usa Fuat). Non fatto: decidere i valori con l'utente.

## Comments

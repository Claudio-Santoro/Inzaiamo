# Guida rimisurata in salita e discesa (SP31 → Erice)

Type: prototype
Status: open
Blocked by: 31

## Question

La guida è tarata in piano (ticket 01: `TUNE` e `ASSIST` in `src/car.ts`). Sulla SP31 ci sono pendenze del 10–15% e
tornanti a 180° (`docs/research/salita-erice.md`): come si comporta l'auto e cosa va ritoccato perché la salita sia
divertente come la città.

Oggi:
- terreno e strade alla quota vera (`salita.bin`, `terrain.ts`, `roadnet.ts`), `heightAt` passato al kit;
- `tests/salita.page.ts` controlla solo che l'auto non scenda sotto la superficie uscendo di strada;
- i piloti automatici arrivano in cima al 100% con salute 100 (`tmp-vista/auto2.mjs`).

Da misurare, con il banco del ticket 01 (branch `wayfinder/01-rapier-vs-jolt`) adattato alla salita e per tutte e
4 le auto:
- velocità massima e tempo 0–100 in salita al 6%, 10% e 15%; velocità in discesa e spazio di frenata;
- tornanti: raggio minimo, derapata col freno a mano, testacoda in discesa;
- stabilità: decollo sui dossi, rollio in curva con pendenza laterale, ribaltamenti;
- gli aiuti `ASSIST` (`aMax`, `grip`, `drift`) in pendenza: oggi lavorano sulla velocità orizzontale?
- tempo del giro SP31 contro il tempo atteso e contro i rivali (ticket 28).

Vincoli:
- in piano la guida deve restare identica: le misure del ticket 01 si ripetono e devono tornare uguali;
- il kit in `src/physics/` resta invariato: ritocchi solo in `car.ts`;
- determinismo (`npm run determinismo`) e `npm test` verdi.

Fatto quando: tabella delle misure prima e dopo per le 4 auto, eventuali ritocchi motivati dalle misure, guida in
piano invariata, prova sul telefono in salita.

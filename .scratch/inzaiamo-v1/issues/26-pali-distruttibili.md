# Pali e arredo che si rompono

Type: task
Status: resolved

## Question

Oggi lampioni, palme e alberi sono corpi statici: prenderli è uno schianto e costa salute. L'utente vuole che i
pali **si rompano** e non contino come schianto (richiesta del 2026-12-03).

Proposta da verificare:
- lampioni (e poi segnali e paletti) fuori dal compound statico;
- urto rilevato nel passo fisso (auto entro ~1 m dal palo, sopra una certa velocità), così resta deterministico;
- il palo si piega o cade: matrice dell'istanza ruotata, oppure corpo dinamico per qualche secondo;
- l'auto perde un po' di velocità ma non salute;
- a gara finita o alla ripartenza i pali tornano su.

Attenzione:
- `city.ts` e la verifica della rete (`rete.page.ts`, voce "arredo") toccano gli stessi lampioni;
- determinismo da rimisurare (`npm run determinismo`).

Fatto quando: a 60 km/h contro un lampione il palo cade, la salute non scende e i test sono verdi.

## Answer

Implementato (2026-12-04):
- `src/city.ts`: lampioni tolti dal compound statico Jolt (restano le auto in sosta e `debug.lamps` invariato per `tests/rete.ts`). Introdotto `breakableProps` con griglia spaziale a celle di 20 m: rileva l'urto contro l'ingombro orientato dell'auto (`1,15 × 2,25 m`) nel passo fisso, aggiorna la matrice dell'istanza della sola cella coinvolta facendo piegare/scivolare il lampione lungo la direzione d'urto con rimbalzo a terra, e ripristina tutti i pali con `resetProps()`.
- `src/car.ts`: aggiunti `vel()` e `knock(factor)` (frena l'auto dell'8% per palo aggiornando `lvx/lvz`, così al passo successivo non scatta il calcolo del danno e la salute non scende).
- `src/main.ts`, `src/audio.ts`: chiamata a `city.stepProps` nel passo fisso, schiocco metallico (`audio.pole()`) e scintille leggere (`fx.hit(0, 0.12, ...)`), `city.resetProps()` alla fine gara, al riavvio e all'uscita dal menu.
- `tests/palo.page.ts` + `tests/smoke.spec.ts`: test automatico a ≥ 60 km/h contro un lampione reale su Via Fardella (86,8 → 80,6 km/h, 1 palo abbattuto, 0 salute persa sull'urto, `resetProps` lo rialza).
- Determinismo (`scripts/determinismo.mjs`): Chromium, Firefox e WebKit identici al bit su 20 s (`REF` aggiornato in `prova.html` da `dda34d3a998d8b9d` a `b5f0913a3b229bb9`).

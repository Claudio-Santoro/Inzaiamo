# Pali e arredo che si rompono

Type: task
Status: open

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

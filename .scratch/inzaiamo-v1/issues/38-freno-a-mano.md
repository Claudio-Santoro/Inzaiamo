# Freno a mano che non funziona bene

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-09: il freno a mano al momento non funziona bene.

Dove sta oggi:
- in `src/car.ts`: `ASSIST.drift`, `driftGrip`, `driftDecel`, `driftIn`, `driftOut` e `TUNE.maxHandBrakeTorque` (1500);
- l'input è in `src/input.ts` (tasto e pulsante touch).

Prima di toccare i valori, chiedi all'utente cosa non va. Le ipotesi da verificare:
- non fa girare l'auto abbastanza, oppure la fa girare troppo;
- frena troppo e uccide la velocità;
- la derapata non finisce quando lo si rilascia;
- su telefono il pulsante non risponde, o il tocco multiplo si perde.

Misura come nel ticket 31 con `node scripts/guida.mjs` (serve `npm run dev`). Aggiungi una prova "inversione col freno
a mano" (es. a 60 km/h: angolo di imbardata in 1 s e velocità persa) e confronta prima e dopo. L'obiettivo è il
riferimento del genere: entrare in derapata controllata, uscirne con poca perdita di velocità, senza testacoda.

Fatto quando:
- le misure prima/dopo sono scritte nel ticket;
- la guida senza freno a mano è invariata (stesse misure del ticket 31);
- il determinismo è identico;
- `npm test` è verde.

## Comments

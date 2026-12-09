# Replay da sistemare

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-09: il replay è da sistemare.

Oggi c'è solo il rallentatore dello schianto in `src/crashfx.ts`:
- ring buffer di `POSE_CAP = 110` pose (~1,8 s) dell'auto del giocatore e delle sue 4 ruote;
- riparte da ~0,55 s prima dell'urto a 0,35× mentre la fisica continua.

Da chiarire con l'utente prima di cambiare:
- cosa non va nel replay di oggi: camera, durata, rivali fermi (le loro pose non sono registrate), scatti, momento
  sbagliato;
- oppure se vuole un **replay di fine gara** rivedibile, come nei giochi del genere.

Vincoli:
- le pose si registrano nel passo fisso, quindi il replay resta compatibile col multiplayer;
- memoria limitata su mobile (stimare i KB per minuto di gara con 6 auto);
- fps del telefono da misurare durante il replay.

Fatto quando:
- l'utente approva su telefono;
- `npm test` è verde.

## Comments

- 2026-12-09 (Claude, sessione in autonomia): non toccato. Il ticket chiede di chiarire con l'utente cosa non va nel
  rallentatore di oggi (camera, durata, rivali fermi, momento) o se vuole un replay di fine gara. Domanda aperta per
  l'utente.

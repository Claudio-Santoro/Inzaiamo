# Replay da sistemare

Type: task
Status: resolved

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

## Answer

Risposta dell'utente del 2026-12-10: nei replay degli scontri le altre auto non ci sono più.

**Causa**: il replay rivede le pose registrate dell'auto del giocatore, da 0,55 s prima dello schianto a 0,35×,
mentre la fisica continua. Traffico, rivali e auto in sosta invece restavano disegnati dove sono *adesso*: l'auto
urtata era già stata spinta via, e nel replay il giocatore andava a sbattere contro il nulla.

**Correzione** (`crashfx.ts`):
- `ReplayTrack`: altre pose registrate nello stesso buffer dell'auto, a ogni frame, e rimesse durante il replay con
  la stessa interpolazione. Sono tre:
  - le matrici delle `InstancedMesh` di traffico e rivali (`instancedTrack`);
  - le ultime 12 auto in sosta spostate, con indice, posizione e rotazione (`city.replayTrack`);
- a replay finito, le auto in sosta tornano alla loro posa vera (`end`). Traffico e rivali sono riscritti a ogni
  frame dal loro `sync`.

Memoria: ~110 pose × (traffico + 2 gare + sosta), circa 400 KB. La fisica non cambia: determinismo invariato.

Test nuovo in `npm test`, «nel replay dello schianto anche le altre auto tornano a quel momento»
(`tests/replay.page.ts`): un'auto che avanza torna indietro insieme al giocatore e a replay finito resta dove la
mette il suo sync.

Non fatto: la prova dell'utente su telefono e gli fps durante il replay.

## Comments

- 2026-12-09 (Claude, sessione in autonomia): non toccato. Il ticket chiede di chiarire con l'utente cosa non va nel
  rallentatore di oggi (camera, durata, rivali fermi, momento) o se vuole un replay di fine gara. Domanda aperta per
  l'utente.

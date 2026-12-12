# Menu in stile arcade (riferimento Burnout)

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-12: "menu in stile Burnout, non questo AI slop".

Il menu attuale è del ticket 25 (schede gara, prova a tempo, guida libera, auto, audio, comandi). Va ridisegnato con il
linguaggio dei menu arcade di corse anni 2000: grandi tipografie inclinate, movimento, colore forte, transizioni secche,
suoni di navigazione, sfondo vivo (la città in movimento o l'auto che gira), non pannelli piatti centrati.

Vincoli:
- **ispirarsi al genere, non copiare**: niente grafica, font, loghi o layout riconoscibili di Burnout/EA;
- skill `impeccable` e sistema in `DESIGN.md` (un colore per città); il logo del ticket 53 in testa;
- telefono in orizzontale, touch e tastiera/gamepad, testi IT + EN, nessuna informazione affidata solo al colore;
- il menu non deve abbassare gli fps del gioco sotto (vedi memoria: l'HUD ridisegnato a ogni frame era il limite).

Da fare: prima 2-3 bozze (prototipo, skill `prototype`) da mostrare all'utente, poi la scelta, poi l'implementazione.

Fatto quando:
- l'utente ha scelto una bozza;
- tutte le voci del ticket 25 restano raggiungibili;
- scatti su telefono e PC; `npm test` passa.

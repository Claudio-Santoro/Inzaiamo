# NOS: suono ed effetto migliori

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-12: suono ed effetto del NOS migliori.

Oggi: turbina del boost sintetizzata in `src/audio.ts` (`boostOsc`, rumore filtrato) e fiammata in `src/crashfx.ts`.
Da fare:
- suono: attacco (sfiato/"pssh" all'attivazione), soffio continuo che sale, rilascio; campioni CC0 registrati se la
  sintesi non basta (licenza in `assets/master/audio/CREDITS.md`);
- effetto: fiammata dagli scarichi più viva, scie/linee di velocità, FOV della camera che si allarga, leggero tremolio
  (skill `game-feel`), vibrazione con `haptic`;
- tutto nel passo fisso dove tocca la logica; nessun costo visibile sugli fps del telefono.

Fatto quando:
- video o scatti prima/dopo, ascolto confermato dall'utente;
- fps del telefono misurati; `npm test` passa.

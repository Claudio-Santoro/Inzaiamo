# Colonna sonora jazz fusion

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-12: soundtrack in stile jazz fusion, come Gran Turismo.

Da decidere:
- **provenienza**: brani originali nel genere. Non brani di Gran Turismo né di artisti noti senza licenza. Opzioni:
  musica CC0/CC BY per uso commerciale (licenza annotata in `assets/master/audio/CREDITS.md`), commissione, o
  composizione propria;
- quanti brani (menu, guida libera, gara) e se cambiano col momento del giorno (ticket 46);
- volume musica nel menu audio (nuovo bus accanto a motore/effetti del ticket 29), ducking in countdown e urti.

Vincoli:
- peso web: streaming e caricamento pigro (Opus/WebM), mai nel primo avvio; HD in `assets/master/audio/`;
- `onAppPause` da `src/platform.ts` ferma la musica.

Fatto quando:
- almeno 3 brani con licenza documentata;
- musica in menu e in gioco, volume regolabile e salvato con `storage`;
- avvio non rallentato (misura); `npm test` passa.

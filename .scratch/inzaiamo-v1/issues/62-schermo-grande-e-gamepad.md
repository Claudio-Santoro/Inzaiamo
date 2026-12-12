# Schermo grande (TV 50") e gamepad sul PC

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-12: gioco giocabile su schermi grandi (50 pollici) e con un joystick collegato al PC.

Oggi:
- in guida il gamepad c'è già (`src/input.ts`, mappatura "standard" fissa: levetta sinistra sterzo, RT gas, LT freno,
  A freno a mano, RB boost, Y raddrizza);
- **il menu non si naviga col pad** (`src/main.ts:509`, ticket 25: "gamepad nel menu e nel garage", "gamepad
  rimappabile");
- la risoluzione segue `devicePixelRatio` con un tetto per preset (`src/graphics.ts`): su una TV 4K il tetto può dare
  un'immagine sgranata o costare troppo.

Da fare:
1. **gamepad ovunque**: menu, finestre (audio, comandi, lingua), fine gara, replay, elicottero (ticket 48). Focus
   ben visibile (non solo colore), croce/levetta per muoversi, A conferma, B indietro, Start apre il menu. Si deve
   poter giocare dall'avvio alla fine senza mouse e tastiera;
2. **gamepad rimappabile** nella finestra COMANDI, salvato con `storage`; pad non "standard" (DirectInput, joystick
   generici) riconosciuti o almeno rimappabili; zona morta regolabile;
3. **vibrazione** del pad (`vibrationActuator`) negli urti, nel NOS (ticket 59) e nel countdown, accanto a `haptic`;
4. **schermo grande**: HUD e menu leggibili a 3 m di distanza (scala UI per schermo grande, margini sicuri per i
   bordi tagliati delle TV), preset grafico che regge 1080p e 4K (risoluzione dinamica o tetto di pixel), schermo
   intero e cursore nascosto mentre si gioca;
5. icone dei pulsanti sullo schermo come quelle del pad (generiche, niente loghi Xbox/PlayStation).

Vincoli: testi IT + EN; la guida resta nel passo fisso (stesso `Input` per tutti i dispositivi); nessun cambiamento a
`TUNE`/`ASSIST` (se capita, rimisurare con `node scripts/guida.mjs`).

Fatto quando:
- partita completa (menu → gara → fine → menu) giocata solo col gamepad su PC;
- scatti a 1920×1080 e 3840×2160, HUD leggibile; fps misurati sul PC a 4K;
- telefono invariato; `npm test` passa.

# Menu del gioco

Type: task
Status: claimed

## Question

Cosa c'è nel menu della v1 e come si presenta (IT + EN, telefono in orizzontale, comandi touch e tastiera).

## Answer

**Prima versione costruita** (2026-12-03, branch `wayfinder/25-menu-gara`, commit `a24255f`), su richiesta dell'utente
"così si può già giocare":
- Il menu si apre all'avvio e dal pulsante MENU nell'HUD, o con Esc; mette il gioco in pausa e nasconde l'HUD.
- Quattro schede:
  - gara takedown sul Lungomare Dante Alighieri (2,2 km);
  - gara takedown nel **centro storico**, circuito nuovo (1,7 km): Viale Regina Elena, Via Roma, Via Libertà, Corso
    Vittorio Emanuele, Viale Duca d'Aosta;
  - prova a tempo su Via Fardella (1,8 km);
  - guida libera.
- Scegliendo un evento, l'auto parte ferma 40 m prima del portale a scacchi e si passa il portale lanciati.
- Stile in `DESIGN.md`, sezione Menu.

**Seconda parte** (2026-12-07, decisione dell'utente: lingua, audio, rimappatura, stelle):
- **Auto:** il selettore c'era già (Fuat, Porcedes, Masuki dal ticket 23); Tanky arriverà con il suo modello.
- **Stelle e progressione:** 0–3 stelle per evento dai record già salvati (gara: 1°, 2°, 3° posto; prove: oro, argento,
  bronzo), sulla scheda e in totale sotto TRAPANI ("STELLE 2/12"). Si distinguono anche senza colore (piene o a contorno)
  e hanno `aria-label`. Con nuovi eventi il totale cresce da solo (3 × eventi).
- **Lingua:** pillola LINGUA nelle opzioni; la scelta va in storage (`inzaiamo.lingua`) e la pagina si ricarica, quindi
  si riparte dal menu. Senza scelta resta la lingua del browser.
- **Audio:** pillola AUDIO: SÌ / NO nelle opzioni, stesso stato del tasto (prima M fisso dentro `audio.ts`).
- **Rimappatura:** finestra COMANDI (solo con tastiera, non sui telefoni) con due tasti per azione: gas, freno, sinistra,
  destra, freno a mano, boost, raddrizza, audio. Salvati in `inzaiamo.tasti` (`src/input.ts`, `e.code`: posizione
  fisica del tasto). Un tasto appartiene a una sola azione; Esc annulla e apre sempre il menu; RIPRISTINA torna ai
  predefiniti. L'aiuto nell'HUD si riscrive dai tasti scelti.
- Verifica: `tmp-vista/menu-check.mjs` (desktop e telefono 844 × 390, IT ed EN, rimappatura, Esc, audio, lingua).

**Ancora aperto:**
- gamepad rimappabile (oggi mappatura "standard" fissa, scritta nella finestra comandi) e disposizione del touch;
- garage completo (Tanky, colori), quando arriva il ticket 23;
- eventi oltre i 4 di oggi (il ticket 06 ne prevede 12).

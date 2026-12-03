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

**Ancora da decidere:**
- garage: scelta dell'auto, quando ci saranno Porcedes, Simasuki e Tanky (ticket 23);
- salvataggi e progressione: stelle dei 12 eventi (ticket 06), record già salvati nel browser;
- lingua scelta a mano (oggi segue il browser);
- rimappatura dei comandi;
- audio on/off nel menu (oggi tasto M).

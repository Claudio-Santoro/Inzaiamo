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

## Comments

- 2026-12-07: **Menu riordinato e garage** (prompt `docs/prompt-menu-garage.md`). Decisioni dell'utente: colori sì (4–6 tinte per auto), auto tutte libere (con 12 stelle massime oggi la soglia di 22 sarebbe irraggiungibile), cielo tra le opzioni.
  - **Menu:**
    - prima schermata = scelta dell'evento: testata compatta, fila di schede che scorre di lato se serve, poi pillole AUTO + opzioni, poi crediti;
    - a 844 × 390 il menu non scorre più: prima scorreva di 283 px e gli eventi erano sotto la piega;
    - auto e cielo usciti dal menu: CIELO è una pillola che cambia a ogni tocco;
    - corretto un difetto di licenza: a menu aperto l'attribuzione OSM non si vedeva (HUD nascosto e crediti del menu senza OSM). Ora i crediti del menu cominciano con OSM (ODbL) e TINITALY.
  - **Garage:** vista del menu con l'auto vera a destra e la camera che le gira attorno (trascinabile).
    - Contenuto: 4 auto con tipo, resistenza in decimi (da `armor`), motore in parole e vernice.
    - Comandi: SCEGLI / ANNULLA, ← →, Esc.
    - Vernici salvate per auto in `inzaiamo.vernice`.
    - Mentre il GLB arriva compare la riga "Arriva in garage…".
  - **Vernice:** `paintCar` in `src/carModel.ts` tinge in TSL solo i pixel di carrozzeria della texture.
    - Maschere misurate sulle texture: Fuat e Tanky per tinta, Porcedes e Masuki per luminosità.
    - Scatti di tutte le tinte sulle 4 auto: `tmp-vista/garage/paint-a.png` e `paint-b.png`.
    - In gioco: `tmp-vista/garage/load-sheet.png`.
    - Il colore va anche ai detriti. Corretti i colori di serie dei detriti di Porcedes (era rosso, è argento) e Masuki (era verde, è bianca).
  - **Verifiche:**
    - scatti IT ed EN a 1280 × 720 e 844 × 390 in `tmp-vista/garage/`; script: `garage.mjs` (flussi SCEGLI, Esc, CIELO) e `load.mjs` (attende il caricamento di ogni auto);
    - `impeccable detect` layout pulito;
    - `npm run build`: JS +1,7 KB gzip, HTML +1,1 KB gzip;
    - `npm test` 5/5.
  - **Da misurare sul telefono:** fps nel garage e tempo di cambio auto. In SwiftShader il primo cambio impiega 30–40 s, ma è il rendering software che occupa il thread principale.
  - **Ancora aperto:**
    - gamepad nel menu e nel garage: oggi il menu non si naviga col pad;
    - eventi oltre i 4 di oggi;
    - auto bloccate dalle stelle, quando gli eventi saranno 12.
  - **Problema trovato e risolto lo stesso giorno:** la Porcedes aveva gli stemmi Mercedes (stella sul baule e sulla targa, stemma sul cofano); tolti, vedi ticket 23.


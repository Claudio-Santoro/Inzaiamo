# Loop di gioco della v1

Type: grilling
Status: resolved

## Question

Quali modalità ha la v1 (takedown, gara contro IA, time trial, free roam), come si vince, cosa sblocca il giocatore e quanto dura una sessione tipo per un appassionato di racing?

## Comments

### Grilling, turno 1 (2026-12-02): "sì a tutto"
- Q1 Città: v1 solo **Trapani**, 2-3 circuiti nella stessa zona; Palermo con la v1.1.
- Q2 Modalità: **guida libera + gara a takedown + time trial** (con fantasma del giro migliore, stesso formato di input registrati del multiplayer). Modalità crash rimandata.
- Q3 Durata: evento 2-4 min, sessione tipica 15-20 min (4-6 eventi).
- Q4 Progressione: stelle 1-3 per evento → sbloccano eventi e 2-3 auto; salvataggio locale, niente account, niente valuta né negozio.
- Q5 Boost alla Burnout: sì; si riempie con derapate, takedown e quasi-incidenti (contromano quando c'è il traffico).

### Grilling, turno 2: "sì a tutto"
- Q6 Gare e time trial su **circuiti chiusi da transenne**; città aperta solo in guida libera.
- Q7 **5 rivali**: seguono la linea del circuito con variazione, fanno takedown anche al giocatore, elastico leggero, 3 livelli di difficoltà.
- Q8 **Takedown** = rivale che entro 2 s da un tuo contatto sbatte forte contro un muro, si ribalta o resta quasi fermo. **Crash del giocatore**: ralenti ~2 s, poi ripartenza automatica in strada (perdi terreno, non la gara).
- Q9 **Stelle**: gara = podio 1 / vittoria 2 / vittoria + N takedown 3; time trial = bronzo/argento/oro.
- Q10 **Traffico civile leggero**: ~10-15 auto visibili, nei due sensi, su binario finché non vengono urtate, poi fisica normale.
- Q11 **3 auto inventate** (leggera, bilanciata, pesante da takedown): stessa fisica, diversi peso, spinta e sterzata; aspetto al ticket 08.

### Grilling, turno 3: Q12 modificata, il resto "sì"
- Q12 Circuiti di Trapani: **anello di Via Fardella**, **lungomare e porto**, e al posto del centro storico la **salita verso Erice partendo dalla funivia** (proposta dell'utente).
- Q12b La salita è **punto-punto**: il senso inverso è la **discesa** Erice → funivia.
- Q12c Va bene un **modello di elevazione del terreno** oltre a OSM, con la sua attribuzione visibile. Fonte e licenza: `docs/research/salita-erice.md`.
- Q13 **12 eventi** (3 percorsi × gara/time trial × due sensi o salita/discesa), 36 stelle; seconda auto a 10 stelle, terza a 22.
- Q14 **Boost** tenuto premuto, consuma la barra; barra sempre visibile con numero o segmenti; touch sopra il gas, Shift, RB.
- Q15 **Guida libera** senza obiettivi nella v1; gli eventi si scelgono dal menu.

### Grilling, turno 4: "Q16: a; sì al resto"
- Q16 Salita sulla **SP31 "Trapani - Martogna - Erice"**, che parte davvero dalla stazione a valle della funivia: 11,1 km, 39 → 703 m, pendenza media 6% (punte 15-17%), ~10 tornanti. Scartata la SP3 Ericina (più tornanti, ma non parte dalla funivia).
- Q17 Terreno da **TINITALY 1.1** (INGV, 10 m, CC BY 4.0); attribuzione IT + EN accanto a OSM: "Tarquini S., Isola I., Favalli M., Battistini A., Dotta G. (2023), TINITALY 1.1, INGV, doi:10.13127/tinitaly/1.1".

## Answer

**v1 = Trapani**, tre percorsi: anello di Via Fardella, lungomare e porto, salita SP31 dalla funivia a Erice (punto-punto, inversa = discesa).
- Modalità: **guida libera** (senza obiettivi), **gara a takedown** (5 rivali con elastico leggero, 3 difficoltà), **time trial** con fantasma. 12 eventi, 36 stelle (gara: podio/vittoria/vittoria + N takedown; time trial: bronzo/argento/oro); seconda auto a 10 stelle, terza a 22. Salvataggio locale, niente account né negozio.
- Evento 2-4 min, sessione 15-20 min. Circuiti chiusi da transenne; città aperta solo in guida libera.
- **Takedown**: rivale che entro 2 s da un tuo contatto sbatte forte, si ribalta, resta quasi fermo o finisce la salute (ticket 05). **Crash**: ralenti ~2 s (replay), poi ripartenza automatica.
- **Boost** alla Burnout: si carica con derapate, takedown, quasi-incidenti, contromano; tasto tenuto premuto (Shift / RB / pulsante sopra il gas).
- **Traffico civile** leggero (10-15 auto su binario finché urtate). **3 auto** inventate: leggera, bilanciata, pesante.
- **Terreno**: TINITALY 10 m per la salita (`docs/research/salita-erice.md`): heightfield a chunk del kit Jolt, strada appoggiata sul profilo lisciato. La guida va **rimisurata** su pendenze e tornanti.

# Audio: motori, sgommate, crash e mix su mobile

Type: research
Status: claimed

## Question

Con quale suono esce la v1: si resta sulla sintesi Web Audio di oggi o si passa a campioni registrati, e come si mixa
sul telefono.

Oggi (`src/audio.ts`): tutto sintetizzato, zero file. Profili motore per auto con cambio marcia, saturazione, burble e
turbina del boost; derapata a 3 strati; scontri stratificati; schiocco dei pali; compressore finale; M o pillola AUDIO
per il muto. Parte al primo tocco.

Da decidere:
- **sintesi o campioni**: bundle GDC di Sonniss (verificare che la licenza permetta l'uso commerciale senza
  attribuzione e la ridistribuzione dentro il gioco), oppure granulare su pochi campioni di motore;
- **peso**: l'avvio deve restare ≤ 800 KB (ticket 09), quindi audio caricato dopo e in cache; la versione HD (ticket 27)
  può avere i campioni completi in `assets/master/`;
- **formato**: Opus/WebM o AAC (Safari iOS), qualità e peso per suono;
- **mix su mobile**: altoparlante del telefono (bassi assenti), cuffie, volume relativo motore / crash / rivali /
  traffico, ducking nei crash e nel rallentatore, suoni 3D dei rivali (`PannerNode`) e costo CPU;
- **ciclo di vita**: sospensione con `onAppPause` (`src/platform.ts`), sblocco audio su iOS, ripresa dopo una chiamata;
- **opzioni**: volumi separati (effetti, motore, musica?) da mettere nel menu (ticket 25), IT + EN;
- musica sì o no, e con quale licenza.

Fatto quando: scelta scritta con fonti di licenza, un confronto ascoltabile sintesi contro campioni per motore e
crash, peso misurato, CPU audio misurata sul telefono medio.

## Comments

### 2026-12-09: ricerca e confronto pronti, in attesa dell'ascolto sul telefono

- Ricerca con fonti primarie: `docs/research/29-audio.md`. Proposta: ibrido (campioni per crash e derapata, motore ai
  campioni solo se vince l'ascolto, sintesi come ripiego a 0 KB); Opus/WebM + AAC `.m4a` di ripiego scelti con
  `decodeAudioData`; niente musica in gara; volumi Generale / Motore / Effetti nel menu.
- Sonniss (licenza v2.0 del 27/08/2026): commerciale sì, nessuna attribuzione, ma vietato ridistribuire i suoni "as
  sound effects" e la consegna web (file scaricati singolarmente dal browser) non è nominata: serve conferma scritta
  prima di usarli. Il confronto usa quindi solo CC0 di Freesound.
- Pagina `audio.html` (esclusa dal gioco): prova A sintesi / B campioni per motore (stessa guida di 10 s) e urti, peso,
  CPU con `OfflineAudioContext` (20 s tutto acceso). Campioni CC0 in `public/audio-prova/`: motore Elantra
  (microman502 #865228) in 3 loop da 2 s a ~760 / 2 040 / 2 450 giri (stimati dall'altezza dello scoppio), lamiera
  (harrisonlace #798843) e cofano (LPA134 #329516); Opus 64 kbit/s mono, **85 KB in 7 file**. Nessuna derapata CC0
  verificata.
- CPU su PC (Chromium headless, 8 core): sintesi 6,5–11,7% di un core, campioni 4,6%. Sul telefono: da misurare.
- Corretti in `src/audio.ts`: l'audio si sospende con `onAppPause` e riprende quando la pagina torna visibile o al
  tocco (anche dallo stato `interrupted` di iOS); sblocco anche su `pointerup` (col dito `pointerdown` non attiva).

### 2026-12-09: richiesta dell'utente

"Audio da sistemare, farlo più realistico." È la conferma che serve passare dalla sintesi pura a qualcosa di più vero:
campioni di motore (granulare o crossfade per giri), sgommate e crash registrati, coda dei rivali in 3D. Se il ticket
è ancora `claimed` da un'altra sessione, aggiungi lì questa richiesta invece di aprire un ticket nuovo.

### 2026-12-09 (sera): urti registrati nel gioco

- `src/audio.ts`: l'urto usa la lamiera registrata (3 lamiere, il cofano sopra 0,7 di intensità, un po' più grave
  negli urti forti). Restano sintetici il colpo basso (l'altoparlante del telefono non ha bassi nei campioni) e le
  schegge. I 4 file (39 KB, Opus, CC0) si scaricano dopo il primo tocco. Prima che arrivino, o se il browser non
  decodifica Opus in Web Audio (vecchi Safari), la lamiera resta sintetica come prima.
- Prova con `OfflineAudioContext` in Chromium: colpo iniziale con lo stesso volume (RMS 0,081 contro 0,079), coda
  registrata fino a 1,3 s (RMS 0,010 tra 0,7 e 1,2 s, dove la sintesi tace).
- **Motore: ancora in sintesi.** I loop CC0 arrivano a 2 450 giri, il gioco va fino a ~6 800, quindi il campione suona
  fino a 2,8 volte più veloce. Decide l'ascolto su `/audio.html` (online), prova A contro B.
- Restano: scelta del motore, derapata registrata (nessuna CC0 verificata), CPU sul telefono, volumi separati nel menu.

### 2026-12-11: chiusura

- **Bus e volumi**: motore (anche rivali ed elicottero) ed effetti su due bus; nel menu MOTORE ed EFFETTI a passi di 25%
  (100 → 75 → 50 → 25 → 0), IT + EN, in `storage`. AUDIO SÌ/NO e il tasto M restano il muto generale. Bip del countdown
  e avviso di salute bassa vanno dritti al master: nessun volume li spegne (l'avviso non è affidato solo al colore).
- **Ducking**: a ogni urto il bus motore scende di 6 dB e torna in ~0,3 s.
- **Rivali in 3D**: i 3 più vicini alla camera (entro 140 m), un dente di sega ciascuno coi giri dalla velocità, più cupi
  e bassi con la distanza, `StereoPannerNode` (non HRTF: sull'altoparlante non si sente e costa di più).
- **Elicottero** (ticket 48): rotore vero al posto del motore a giri fissi, rumore cupo battuto a ~19 Hz più turbina.
- **CPU** (Chromium headless su PC, `/audio.html` → Misura, 3 prove): guida libera 6,1–6,4% di un core (prima
  6,2–7,3%), in gara con 3 rivali 9,0–11,5%. Rotore e rivali si scollegano dal grafo dopo 1 s di silenzio: collegati
  sempre, la guida libera saliva a ~10%.

### 2026-12-11 (pomeriggio): l'utente preferisce i campioni, cerca suoni migliori

- All'ascolto su `/audio.html` la prova B (campioni) piace di più della sintesi; chiede suoni migliori e più fedeli.
- Ricerca CC0 su Freesound: niente Panda, Jimny, A35 o A4 V6. Scartati (rumore di strada senza armoniche o registrati
  col telefono): Daihatsu Taft #632734, Citroën C3 #633139, WRX #273334, Impreza #369797, Escort #141269. La Mini
  Cooper S #669622 ha solo ~4 s di tirate (840–1 300 giri nel resto).
- Trovata: Toyota Supra turbo al banco prova (editboy23 #496171, CC0): minimo a ~950 giri e rampa continua fino a
  8 360. `scripts/build-motore.mjs` segue i giri (somma delle armoniche con continuità), stira ogni finestra perché i
  giri restino fermi e chiude il loop su un numero intero di cicli: 10 loop da 918 a 8 196 giri, stabili entro
  l'1–2%, 49 KB in tutto. Su `/audio.html` è la prova **C · Supra**; CPU 2,4% di un core su PC (sintesi 3,7%).
- A pagamento e fedele: libreria Fiat Panda 1980 (Krampfstadt Studio, 65 $, A Sound Effect / Sonniss); licenze che
  ammettono i giochi senza crediti ma non nominano la consegna web. Per Jimny, A35 e A4 V6 nessuna libreria trovata.
- Prossimo passo: decide l'ascolto di C. Se piace, entra nel gioco al posto della sintesi (tutte le auto, timbro per
  auto con filtri e pitch, oppure la sola Tanky che ha un 6 cilindri) e si aggiorna la risposta sotto.

### 2026-12-12: scelto il motore C, urti registrati per ogni tipo

- L'utente approva il motore C (Supra). Non è ancora nel gioco: manca la scelta fra tutte le auto (timbro per auto) e
  la sola Tanky.
- Urti: 13 nuovi file CC0, tutti registrazioni di oggetti veri con provenienza dichiarata (fonti e tagli in
  `assets/master/audio/CREDITS.md`), 201 KB in tutto con i 4 vecchi, scaricati dopo il primo tocco. In `src/audio.ts`:
  urto leggero = lamiera; medio = cofano + rottami; forte = Peugeot 406 contro Ford KA dall'abitacolo + rottami;
  auto distrutta (`audio.wreck()`, nuovo) = lo stesso schianto da fuori + crollo di detriti; vetro sfondato = finestrino
  d'auto rotto (3 varianti), incrinato = faro; palo, semaforo, cartello = palo d'acciaio o cartello (3 varianti).
  Finché non arrivano, o se il browser non decodifica Opus, resta la sintesi.
- `/audio.html`: un pulsante per tipo di urto, che chiama le stesse funzioni del gioco.
- All'ascolto la serie non piace: troppi oggetti qualsiasi (ferraglia, altalena, cartello). Sostituita con gli effetti
  da film della Sunset Editorial Library (CC0, craigsmith): auto contro albero, scontro fra due auto, auto contro
  cabine telefoniche, lamiera da foley, vetri, cassetta delle lettere per i pali. 15 file, 180 KB; resta il faro.
  Scartati in CC-BY: suoni fatti con l'IA, montaggi con materiale non commerciale, macchinine.
- Seconda bocciatura: nel palo si sente una voce (era una scena di film di 36 s), e lamiera e vetri non sono fedeli.
  Terza serie: lamiera e vetri da uno scuolabus vero distrutto con un muletto (kyles #451665), schianto forte da film
  con vetri, palo = lamiera più corrimano d'acciaio che risuona. 12 file, ~120 KB. Ogni taglio passa da un rilevatore di
  voce in Node, tarato sul vecchio palo.
- Motore C nel gioco su tutte le auto (scelta dell'utente), timbro per auto dai `PROFILES` relativo alla Tanky:
  altezza (basePitch, attenuata con esponente 0,6), passa-basso (cutoffBase + cutoffGas), risonanza del vano motore
  (formant1, +5 dB); restano per auto fischio di trasmissione e scoppiettio in rilascio. Misura a 4 000 giri: Fuat la
  più brillante, Masuki la più cupa. Finché i 10 loop non arrivano suona la sintesi, poi gli oscillatori si fermano.
  CPU dell'audio di gioco su PC: 4,25% di un core con C, 3,65% con la sintesi. Rivali ancora in sintesi.
- All'ascolto "sembrano tutti uguali": i ritocchi derivati dai profili della sintesi erano troppo piccoli. Ora ogni auto
  ha un carattere esplicito (`PROFILES[id].rec`): saturazione → passa-alto → risonanza → passa-basso, altezza piena e
  volume d'uscita misurato. Fuat sottile e nasale (bassi ~11%, acuti 15%), Porcedes ruvida (bassi 21–32%, acuti 10–12%),
  Masuki cupa (bassi 41–62%, acuti 1–3%), Tanky il 6 cilindri com'è (bassi 30–39%, acuti 4–8%); livelli entro ±3 dB.

## Answer

La v1 esce **ibrida**: urti con la lamiera registrata (CC0, 39 KB, dopo il primo tocco), tutto il resto in sintesi.

- **Motore: sintesi.** I loop CC0 che abbiamo arrivano a 2 450 giri contro i ~6 800 del gioco (fino a 2,8 volte
  accelerati), e Sonniss non ha set completi di un motore e chiede un permesso scritto per la consegna web. La sintesi
  copre tutti i giri, ha un timbro per auto e pesa 0 KB. Si rivede se arriva una rampa di giri CC0 completa o il sì
  scritto di Sonniss (metodo a grani, `docs/research/29-audio.md` §5); la prova A/B resta su `/audio.html`.
- **Derapata: sintesi** (nessuna CC0 verificata).
- **Formato**: Opus/WebM; dove Web Audio non lo decodifica resta la sintesi. **Peso**: 39 KB fuori dall'avvio.
- **Mix**: bus motore / effetti, ducking negli urti, rivali −10 dB a 10 m e in stereo, compressore finale.
- **Ciclo di vita**: sospensione con `onAppPause`, ripresa alla pagina visibile e al tocco, sblocco su `pointerup`.
- **Musica**: nessuna nella v1.
- **Resta da fare sul telefono medio**: aprire `/audio.html` e premere Misura (CPU audio reale); in gara, se il
  telefono scatta, scendere a 2 rivali udibili (`RIVAL_VOICES`).

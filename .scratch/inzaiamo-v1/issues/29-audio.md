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

# Audio: motori, sgommate, crash e mix su mobile

Type: research
Status: open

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

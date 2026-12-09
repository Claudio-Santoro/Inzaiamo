# Easter egg: l'elicottero della Caserma Giannettino

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-09:
- nella Caserma Giannettino (Corso Piersanti Mattarella, muro dal ticket 35, OSM `landuse=military` 80161282) c'è un
  elicottero;
- **solo in guida libera** la caserma è aperta: scontrandosi in un punto preciso del muro (come il binario 9¾) si passa
  dentro, e l'elicottero diventa guidabile;
- si vola dove si vuole;
- dal menu si sceglie un'auto e poi dove rinascere:
  - sulla strada più vicina al punto in cui si trova l'elicottero;
  - oppure di nuovo alla caserma.

Da progettare:
- **elicottero**: modello originale senza marchi né insegne militari reali, low poly (Blender, `assets/master/`),
  rotori animati, ombra a terra;
- **ingresso segreto**: una sezione del muro senza collisione (con un indizio visivo leggero), attiva solo in guida
  libera. In gara il muro resta pieno;
- **volo**: comandi arcade, cioè salire/scendere, avanti/indietro, virata. Il corpo Jolt è cinematico o dinamico
  senza ruote. Quota minima dal terreno con `level()`/`terrain`, tetto (es. 600 m, Erice è a ~750 m: da decidere),
  confini della mappa. I comandi sono rimappabili e funzionano su touch e tastiera, IT + EN;
- **streaming**: volando si va più veloci e più in alto che in auto, quindi i riquadri (`BatchedMesh`, LOD,
  impostor) vanno controllati sopra la città e verso Erice. Misurare draw call e fps;
- **rinascita**: proiettare la posizione dell'elicottero sul punto di strada più vicino (`roadnet`), con l'orientamento
  lungo la strada; in alternativa il punto fisso della caserma;
- audio del rotore (coordinare con il ticket 29).

Fatto quando:
- l'utente lo prova su telefono;
- le gare sono invariate (determinismo identico con la gara);
- `npm test` è verde.

## Comments

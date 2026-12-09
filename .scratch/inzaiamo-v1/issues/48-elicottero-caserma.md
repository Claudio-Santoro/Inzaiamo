# Easter egg: l'elicottero della Caserma Giannettino

Type: task
Status: resolved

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

## Answer

Fatto il 2026-12-10, prima versione da provare sul telefono. Ho scelto io il varco, la piazzola, i comandi e il
tetto, perché l'utente era fuori.

- **Varco** (`CASERMA_VARCO` in `landmarks.ts`): a metà del tratto di muro lungo Corso Mattarella (1494, −264). Quel
  pezzo ha l'intonaco più chiaro e niente lesena: è l'indizio leggero. Il muro resta solido per la fisica, sempre:
  - **solo in guida libera** (`current === -1`, nessun evento in corso o in countdown), chi ci va contro a più di
    1 m/s entro 4,2 m dal varco passa dentro. L'auto ricompare nel prato della caserma, 16 m davanti all'elicottero;
  - in gara il muro è un muro come prima. Determinismo delle gare invariato: il codice delle gare non è cambiato.
- **Elicottero** (`src/heli.ts`): modello low poly originale fatto in codice, verde oliva, senza marchi né insegne.
  Ha rotore e rotore di coda animati e fa ombra a terra. Non è un GLB in `assets/master/`: da fare in Blender se
  l'utente lo vuole più bello.
- **Salire a bordo**: fermarsi (sotto 4 m/s) a meno di 7,5 m dalla piazzola (1528, −500). Compare un banner con i
  comandi (IT + EN).
- **Volo arcade** a passo fisso, senza corpo Jolt. Usa gli stessi comandi dell'auto, quindi già rimappabili, su
  tastiera, touch e gamepad:

  | Comando | Effetto |
  |---|---|
  | gas | avanti (fino a 151 km/h) |
  | freno | indietro |
  | sterzo | virata |
  | boost | sale (9 m/s) |
  | freno a mano | scende |

  - Un raggio verso il basso trova tetti e terreno, così si può posare sui palazzi.
  - Tetto a 950 m (Erice è a ~750); confini = la città con 400 m di margine.
  - Niente urti laterali coi palazzi: andandoci contro si sale sul tetto (`ponytail`).
- **Atterrare**:
  - R (azione "reset") o il menu → ATTERRA SULLA STRADA: l'auto rinasce sul punto di strada più vicino (larga
    almeno 5 m, no vicoli), orientata lungo la strada;
  - TORNA IN CASERMA: auto accanto alla piazzola;
  - l'auto si sceglie dal garage del menu come sempre;
  - avviare un evento dal menu riporta l'elicottero in caserma.
- **Camera**: 13 m dietro e 4,5 m sopra, FOV come l'auto.
- **Streaming**: terreno, fondali e città seguono la camera. In quota le draw call scendono (preset basso: 90–105 in
  strada, 60 a 128 m, 52 a 307 m).
- **Audio**: per ora il motore a regime costante; il rotore vero va con il ticket 29.

Prova automatica (Playwright, preset basso): varco → dentro → a bordo → 128 m → virata → 307 m → R → auto sulla
strada a (1576, −989). Scatti in `tmp-vista/t48/h-*.png`. `npm test` verde (6/6).

Non fatti:
- prova dell'utente sul telefono;
- fps in volo sul telefono;
- modello Blender;
- suono del rotore.

## Comments

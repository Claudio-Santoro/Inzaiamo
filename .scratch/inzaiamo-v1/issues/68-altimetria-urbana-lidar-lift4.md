# Altimetria urbana estesa a Trapani e Casa Santa (LiDAR DTM 2 m + LIFT 4 m)

Type: task
Status: resolved

## Question

Figlio del ticket di ricerca [56](56-citta-piu-realistica.md) (`docs/research/56-citta-piu-realistica.md`), priorità 3 (scelta confermata dall'utente: **`LIFT = 4 m` + fusione LiDAR DTM 2 m**).

Oggi `src/terrain.ts` usa `const LIFT = 25`, che schiaccia a `0 m` l'**81,7%** della superficie urbana di Trapani + Casa Santa e l'**87,3%** dei punti stradali urbani, cancellando dislivelli reali di `15–25 m` (Santuario Annunziata / Villa Pepoli `15,7 m`, Carcere `14,6 m`, Cittadella della Salute `20,7 m`, Stadio Provinciale `20,9 m`). Inoltre, in area urbana TINITALY 10 m presenta errori locali fino a `~13 m` rispetto al **LiDAR MASE DTM 2 m** già presente in `~/dati/lidar-trapani/tif/`.

Da fare:
- **Fondere il LiDAR MASE DTM 2 m** (CC BY 4.0) dentro i nodi urbani di `public/data/dem.bin` in `scripts/build-dem.mjs` (con transizione morbida sul bordo delle 11 tessere verso TINITALY/1.1): **`+0 KB`** su `dem.bin`, eliminando falsi dossi edilizi in città.
- **Abbassare `LIFT` da `25` a `4` m** in `src/terrain.ts` (e verificare `src/landmarks.ts` dove oggi `l.x < 1500 ? 0 : level(...)` va allineato a `level(l.x, l.z)`):
  - centro storico (`2,1–2,7 m`), Via Fardella (`1,6–2,7 m`), Villa Margherita e banchine porto restano puliti e raccordati a `0 m` col mare `SEA_Y = -0.8`;
  - il **69,8%** delle strade (`1.750 / 2.507`, `304,1 km`) e tutta la fascia Annunziata → Carcere → Cittadella → Stadio → Casa Santa → Erice prendono il dislivello vero.
- **Rigenerare `public/data/salita.bin`** (`npm run salita`, peso stimato `~743 KB`, `+43` chunk Jolt heightfield, `+0` draw call su WebGL2) e verificare:
  - che i difetti della rete stradale (`tests/smoke.spec.ts`, `RETE_MAX`) non peggiorino (correggendo eventuali gradini/scarpate sui nuovi incroci urbani);
  - che le basi di edifici (`gnd`), alberi, pali, auto in sosta e graffiti seguano correttamente `level(x, z)` nelle nuove zone in pendenza;
  - che il banco di guida (`scripts/guida.mjs`) e il determinismo (`npm run determinismo`) restino stabili.

Vincoli: nessun gradino sulle banchine/porto né sul circuito di Via Fardella e Lungomare; draw call invariate; `npm test` 7/7.

Fatto quando:
- scatti prima/dopo della salita urbana (Annunziata, Stadio Provinciale, Cittadella della Salute, Casa Santa) che mostrino la pendenza reale senza fessure né edifici sospesi;
- misure peso `salita.bin`, difetti della rete, RAM Jolt e fps/`?misura`;
- `npm run build`, `npm run build:hd` e `npm test` passano.

## Answer

### Cosa è stato fatto
- **Fusione LiDAR DTM 2 m in `dem.bin`** (`scripts/build-dem.mjs`, lettore tessere spostato in `scripts/lidar-tiff.mjs`, condiviso con `build-edifici-lidar.mjs`):
  - ogni nodo da 10 m prende la media dei pixel LiDAR nei ±5 m (11 tessere, **104 867 nodi**); verso bordi e buchi del LiDAR si torna a TINITALY in 100 m (distanza chamfer + smoothstep); il mare resta quello di TINITALY;
  - riproducibile: riscaricato `w42080_s10.tif` in `~/dati/tinitaly/` (lo script senza LiDAR rigenera il `dem.bin` di prima **identico al byte**); `node scripts/build-dem.mjs ~/dati/tinitaly/w42080_s10/w42080_s10.tif [cartella-tif | --senza-lidar]`;
  - `dem.bin` stesso peso (**+0 KB**), attribuzione in `dem.json` aggiornata (i crediti LiDAR MASE erano già in `index.html`).
- **Scoperta: i dislivelli del ticket 56 venivano da TINITALY**. LiDAR − TINITALY: costa 0–5 m mediana **+0,3 m**, monte oltre 150 m **−0,6 m** (nessuno scarto di datum), ma nella fascia urbana 5–25 m il LiDAR sta **6–10 m più in basso** (TINITALY a 10 m contava i palazzi). Cava di Via Vecchia di Martogna: −48 m (posteriore a TINITALY). Quote vere sotto la camera: Casa Santa **18,8 m**, Stadio **18,5 m**, Cittadella **14,2 m**, Carcere **0,1 m**, Annunziata **0 m** (sotto i 4 m: resta in piano).
- **`LIFT` da 25 a 4 m** (`src/terrain.ts`); centro storico, porto, Fardella, Lungomare e banchine restano a 0 (stessi scatti di prima).
- **Costo riportato nel budget** (`src/streets.ts`): agli incroci inclinati (ticket 33) ogni strada aveva una stazione ogni 1,5 m per 15 m da ogni bocca; con `LIFT 4` quasi ogni incrocio urbano è un piano all'1–2% e isolati interi erano campionati ogni 1,5 m. Ora il passo viene dalla piega vera del quadrilatero torto (`|x|·d·hw / (2·xl)` ≤ 3 cm, mai sotto 1,5 m): al 12% resta ~1,7 m, all'1–2% diventa 10–20 m.
- **Codice che dava per scontato "piano = quota 0"**:
  - auto in sosta anche sulle strade in salita quasi piane (muso-coda < 20 cm, ~5%), quota da `level()` anche per i posti extra dei viali (nascevano a 0);
  - semafori anche sulle strade in salita (`signage.ts`, quota già da `level()`);
  - linea di arresto anche in salita, con la pendenza trasversale della bocca;
  - landmark: `Math.max(0, level())` per tutti al posto di `x < 1500 ? 0 : level()` (identico per i 13 di oggi, giusto per quelli del ticket 67).
- Impronta di determinismo aggiornata in `prova.html` (`730bee90` → **`040619f4272ab3a8`**).

### Misure (prima = `HEAD` eae5797, dopo = ticket 68)
| | prima | dopo |
|---|---|---|
| strade in salita | 649 / 2507 (139 km) | 1508 / 2507 (261 km) |
| triangoli strade in salita (fisica) | 528k | 748k (senza la correzione delle stazioni: 967k) |
| `salita.bin` | 327 KB | **473 KB** (+146 KB) |
| avvio (A/B alternato, WSL + swiftshader) | 54,0 / 35,9 / 56,1 s | 58,2 / 38,9 / 57,5 s (**+3–8%**) |
| `?misura` Fardella · Medio | 501k tri · 96 draw | 632k tri · **98 draw** |
| `?misura` Villa Margherita · Medio | 621k tri · 81 draw | 677k tri · 83 draw |
| scatti, massimo triangoli inquadrati | 608k (Casa Santa, sera) | **674k** (Stadio, sera; budget 688k) |
| difetti della rete | 884 | **1050** (soglia `RETE_MAX` 1700) |
| difetti oltre 0,3 / 1 / 2 m | 126 / 23 / 10 | 148 / 24 / 9 |
| difetti per km di strada in salita | 6,4 | 4,0 |

- +2 draw call: le celle del terreno ora esistono anche in città. Restano sotto 100.
- Difetti: in assoluto +166, quasi tutti scarti di 5–30 cm. I nuovi più visibili sono "interrotta" su carreggiate affiancate strette (Viale Marche / Viale Emilia Romagna, x ≈ 1800, z ≈ 600–700), dove la scarpata fra le corsie sfiora la linea; i più gravi (2,8 m a 2623,−453) sono nella zona già difettosa dell'incrocio SP31 / Via Sant'Anna.
- **Piloti automatici**: SP31 **100%**, salute 100 (come prima; scossoni sopra 3 g 3 contro 2, nessun urto oltre 8 g). Casa Santa si ferma al **59%** (prima 100%) all'inversione a U nel cul-de-sac in fondo a Via Pizzo Roccazzo (2835,−737): strada, muri e albero sono identici a prima, solo 21 m più in alto (scatti in `tmp-vista/t68/dbg*`); già prima lì prendeva un urto da 26 g. È la fragilità nota delle inversioni a U di questo pilota (con le stazioni di prima si fermava al 31%, all'altra inversione a 2352,−263), non un difetto della strada; resta da rendere robusto il percorso di prova.
- `npm run determinismo`: Chromium = WebKit al bit; **Firefox non verificato** (Playwright Firefox va in SIGSEGV all'avvio in questo WSL, anche senza pagina).
- `scripts/guida.mjs` invariato (pista piana): inversione col freno a mano a 60 km/h 165°, da 20 km/h ferma in 4 m.
- Gara sul banco `tmp-vista/gara.mjs`: 189 s, 372 sorpassi, 2 takedown, passo medio 3,00 ms, nessun errore.
- Scatti prima/dopo giorno e sera in `tmp-vista/t68/prima` e `tmp-vista/t68/dopo` (Fardella, centro, porto, Casa Santa, Annunziata, Stadio, Cittadella, Carcere): nessuna fessura né palazzo sospeso; Casa Santa sale verso Erice con le auto in sosta.
- `npm run build` ✓, `npm run build:hd` ✓, `npm test` **7/7**. fps sul telefono fisico con `?misura` da misurare (qui swiftshader a 4 fps).

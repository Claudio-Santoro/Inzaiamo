# Fardella e Mattarella come nel video dell'utente

Type: prototype
Status: resolved

## Question

L'utente ha girato un video su Via Fardella e Corso Piersanti Mattarella (`VID_20261208_171311.mp4`, 90 s, 4K, 8 dicembre
2026 alle 17:11, dal parabrezza, verso ovest all'imbrunire). Il video è suo e serve solo da riferimento visivo: non entra
nel gioco (insegne e targhe vere). Cosa cambiare perché le due strade somiglino a quelle vere.

## Comments

### 2026-12-09: primo giro

Scatti del gioco alla stessa altezza degli occhi con `node tmp-vista/t35-shot.mjs <cartella>` (4 punti: `m1`, `m2` su
Mattarella, `f1`, `f2` su Fardella); confronto video / prima / dopo in `tmp-vista/t35/confronto.jpg`.

**Cosa mostra il video** (tempi del video):
- spartitraffico di entrambe le strade: filari fitti di **Washingtonia** (palme a ventaglio alte, ~5 m l'una dall'altra)
  su una striscia di terra ed erba con cordolo basso (0–20 s siepe, 32–72 s palme);
- 28–52 s: il lungo muro beige a lesene della **Caserma Giannettino** (OSM `landuse=military`) con cipressi dietro;
- platani sui marciapiedi esterni (56–72 s), auto in sosta fitte su entrambi i lati, vetrine accese, luminarie;
- luce: sole già sotto l'orizzonte, asfalto grigio scuro, ombra lavanda, cielo rosa-viola.

**Differenze col gioco e cosa è stato fatto:**

| # | Differenza | Fatta |
|---|---|---|
| 1 | Fardella: i 156 alberi OSM dello spartitraffico sono latifoglie tonde (OSM li dà `broadleaved`) | sì: palme |
| 2 | Mattarella: nessun albero; le due carreggiate (11 m a 9,4 m di distanza) coprivano lo spartitraffico | sì: carreggiate a 7 m, palme ogni ~5 m |
| 3 | Spartitraffico lastricato come un marciapiede | sì: aiuola di terra ed erba con cordolo, larga quanto lo spazio fra le carreggiate, senza lampioni né sosta |
| 4 | Tramonto tutto arancio, asfalto color sabbia (luce d'ambiente presa dal cielo del tramonto) | sì |
| 5 | Palme con fronde chiare viste da sotto, gonna corta | sì: fronde più scure, normali meno verso il cielo, gonna bruna più lunga |
| 6 | Mattarella quasi senza edifici: OSM ne ha 19 in 60 m da tutto il corso | sì (secondo giro): 269 impronte dal LiDAR |
| 7 | Muro della Caserma Giannettino | sì (secondo giro): bordo dell'area militare OSM |
| 8 | Platani sul marciapiede nord di Mattarella; siepe lungo il cordolo nord di Via Manzoni (0–20 s, non sullo spartitraffico) | sì (terzo giro) |

**Codice:**
- `streets.ts`: `VIALI_A_PALME` (Fardella, Mattarella); lato di tipo 3 = spartitraffico quando oltre c'è la carreggiata
  gemella (stesso nome), anche dove OSM non ha case; `medians` (un punto ogni ~5 m a metà aiuola) esportati;
- `roadnet.ts`: `roadWidth` di Corso Piersanti Mattarella al più 7 m;
- `ground.ts`: sulle lastre, se il colore è più verde che rosso, terra con ciuffi invece delle lastre;
- `city.ts`: alberi OSM entro 6 m da un punto di spartitraffico → palma; `vegetation.ts`: palme sui punti liberi (3,6 m);
- `sky.ts`, tramonto: sole 2,35 → 0,55 (`#ff9a78`), luce dal cielo 0,50 → 0,035, emisfero lavanda 0,24 → 1,1, foschia
  `#b9a0a6`. Giorno e sera invariati.

**Misure** (WebGL2, 960×540, tramonto): draw call +0/+1 (`m1` 25 → 26); triangoli Mattarella 183k → 232k, 248k → 274k;
Fardella 456k → 372k e 459k → 393k (le palme pesano meno delle chiome a ciuffi). `npm test` 5/5 (il primo test passa da
solo, in parallelo è scaduto una volta per carico: 3,4 min su 4), difetti della rete 2344 → 2346, determinismo
identico al bit su Chromium, Firefox e WebKit (`42c07a21a8e8576f`). Fps sul telefono da misurare.

### 2026-12-09: secondo giro, edifici dal LiDAR e muro della caserma

- **Edifici**: `node scripts/build-edifici-lidar.mjs --impronte` aggiunge le impronte che OSM non ha entro 110 m da Corso
  Piersanti Mattarella: celle da 1 m con nDSM ≥ 3 m e primo ≈ ultimo ritorno (gli alberi hanno il primo ritorno molto più
  alto), fuori da strade + 2 m (lo stesso arretramento di `fetch-osm`) e da edifici OSM + 1,5 m, apertura 3×3, isolati
  spezzati dove la quota salta di 2,2 m, contorno esterno semplificato a 0,9 m, area ≥ 30 m². Altezza = 75° percentile;
  sopra 5 m tipo `r` (palazzina). Segnate `l: 1`: la passata le toglie e le rifà, quindi va rilanciata dopo `npm run osm`.
  Risultato: 269 edifici, alti in media 13 m, `fardella.json` +55 KB; gli altri 2958 edifici invariati al bit.
- **Muro**: OSM non ha il muro (nessun `barrier=wall`), ma il bordo sud ed est dell'area `landuse=military` 80161282
  corre a ~12 m dalla carreggiata nord. `landmarks.ts` (`CASERMA`) costruisce da lì 3,4 m di intonaco beige con
  copertina e una lesena ogni ~4,5 m, spostato verso l'interno finché non tocca marciapiede o strada (varchi agli
  ingressi), nella stessa mesh delle Mura di Tramontana (+0 draw call) e con le collisioni in coda allo stesso compound.
- Overpass: i mirror kumi e mail.ru sono fermi (database mancante); l'area è stata letta dall'API principale di OSM
  (`/api/0.6/map`, bbox piccolo).
- **Misure** (WebGL2, 960×540, giorno): triangoli `m1` 232k → 283k, `m2` 274k → 316k, `m0` (davanti al muro) 248k;
  draw call `m1` 26 → 27, Fardella invariata. `npm test` 5/5 al primo giro (in serie, 5,6 min), difetti della rete 2346
  invariati, determinismo `42c07a21a8e8576f` invariato su Chromium, Firefox e WebKit. Scatti in `tmp-vista/t35/dopo7/`
  (`caserma.jpg`: video / tramonto / giorno). Fps sul telefono ancora da misurare.

### 2026-12-09: terzo giro, platani e siepe

- Dal video: nei primi 20 s la siepe sta in aiuole lungo il cordolo del marciapiede di destra (nord) di Via Manzoni, prima
  dell'incrocio con Mattarella, non sullo spartitraffico; dopo il muro (56–76 s) i platani dal tronco chiaro, già
  ingialliti, stanno sul marciapiede nord di Mattarella, con le auto in sosta.
- `streets.ts`: sui pezzi di marciapiede (tipo 1) rivolti a nord, `planes` (un platano ogni ~10 m, a 0,9 m dal cordolo, a
  un quarto del pezzo perché il lampione sta a metà) su `PLATANI` e `hedges` ([x, z, yaw, lunghezza]: 8 m con varchi di 2 m,
  a 0,75 m dal cordolo) su `SIEPI`.
- `vegetation.ts`: specie `plane` (fusto chiaro, chioma larga giallo-verde, impostor da albero) e `hedge` (blocco potato a
  cuscini, scalato lungo la strada, solo da vicino); collisioni: tronco come gli altri alberi, siepe a cubetti da 0,8 m.
- `backdrop.ts`: lo skyline semplificato della città (si accende a terra da x > 1700, senza profondità) spuntava nel cielo
  fra i palazzi come un enorme blocco scuro, peggio con i palazzi nuovi; ora i suoi blocchi entro 500 m sono scartati
  (lì ci sono i palazzi veri).
- Misure (WebGL2, 960×540): `m1` 283k → 357k triangoli (giorno), draw call 27; `m2` 316k → 367k, 31; `v1-manzoni` 350k, 30.
  Scatti in `tmp-vista/t35/dopo8/` e `dopo9/siepe.jpg` (video / tramonto / giorno). `npm test`: 4/5 in serie con la
  macchina carica (load 7), il test di guida scaduto a 4,0 min passa da solo in 3,3 min; difetti della rete 2346,
  determinismo `42c07a21a8e8576f` invariato su Chromium, Firefox e WebKit.

### 2026-12-09: asfalto al tramonto e fps

- Fps sul telefono di prova (`?misura`, dopo platani e siepe): **55–62**.
- Asfalto bruno-arancio al tramonto: spegnendo una luce alla volta, quasi tutto veniva dalla luce d'ambiente PMREM; anche
  con l'asfalto opaco e asciutto restava bruno, quindi non erano i riflessi ma la cupola ambra col sole a 6,5°. Senza il
  disco del sole non cambiava; col sole sotto l'orizzonte la cupola è quasi nera.
- `sky.ts`: nuovo campo `envElev` del preset: la mappa d'ambiente si genera dal cielo col sole a quell'altezza, poi il
  cielo visibile torna com'era. Al tramonto 19° (a 14° vira al giallo, a 25° al ciano), `envInt` 0,02, sole 0,3, emisfero
  `#aa96cc`/`#4f4a52` a 1,1, asciutto (`wet` 0). Giorno e sera invariati (PSNR 49 dB contro lo scatto di prima).
- Asfalto: (47, 25, 10) → (39, 41, 33), grigio neutro; luce media dell'immagine pari o più bassa di prima (Mattarella
  40 → 41, Fardella 69 → 62), perché il ticket 36 vuole il tramonto meno luminoso. Il cielo più rosso e il disco del sole
  rosso-arancio restano al ticket 36. Scatti: `tmp-vista/t35/asf-finale.jpg` (prima a sinistra, dopo a destra).

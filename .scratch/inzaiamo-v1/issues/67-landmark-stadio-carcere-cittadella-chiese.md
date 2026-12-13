# Landmark Blender: Stadio Provinciale, Carcere, Cittadella della Salute e chiese maggiori

Type: task
Status: resolved

## Question

Figlio del ticket di ricerca [56](56-citta-piu-realistica.md) (`docs/research/56-citta-piu-realistica.md`), priorità 2.

Oggi lungo l'asse di Casa Santa / Viale della Provincia e nei viali principali di Trapani mancano i grandi edifici riconoscibili:
- **Stadio Polisportivo Provinciale** (`way/277807894`, `(1821, -1049)`) e **PalaIlio** (`way/105432015`, `(48, 539)`) sono spianate vuote o scatole anonime;
- **Casa Circondariale Pietro Cerulli** (`way/243766050`, `(1648, -1874)`) appare come un edificio basso con saracinesche di negozi al piano terra;
- **Cittadella della Salute** (Viale della Provincia 2 / Via Cesarò 125, `x∈[1650,1950], z∈[-1550,-1180]`) e **Ospedale Sant'Antonio Abate** (`way/137082746`, `(2181, -963)`) si confondono con normali palazzine residenziali;
- tra le **64 chiese** su OSM, solo 6 hanno un modello Blender (`San Lorenzo`, `Gesuiti`, `Purgatorio`, `Sant'Agostino`, `Badia Nuova`, `Duomo Erice`); monumenti chiave come il **Santuario dell'Annunziata (Madonna di Trapani)** sono ancora parallelepipedi anonimi.

Da fare:
- Modellare in Blender (`scripts/build-landmarks.py`, master `.blend` in `assets/master/models/`, GLB ottimizzati con colori nei vertici e grana TSL condivisa come nel ticket 18, ciascuno `≤ 2,5k` triangoli):
  1. **Stadio Polisportivo Provinciale** (tribuna coperta, curve/gradinate, terreno di gioco con righe e porte, 4 torri faro con luci di sera) + **PalaIlio**;
  2. **Carcere Pietro Cerulli** (muro di cinta continuo 6–7 m, torrette/garitte d'angolo, corpi detentivi grigio-ocra senza vetrine);
  3. **Cittadella della Salute** (Palazzo Verde, padiglioni storici e muro di cinta su Via Vecchia Martogna) + **Ospedale Sant'Antonio Abate**;
  4. **5 chiese iconiche mancanti**: **Santuario dell'Annunziata**, **Basilica di San Nicolò**, **San Domenico**, **San Pietro**, **Sacro Cuore** (o **Maria SS. Ausiliatrice**).
- Collegare i GLB in `src/landmarks.ts` con `hideRadius` mirato per sostituire le scatole OSM mantenendo le collisioni fisiche, e illuminazione serale (`uplight` / fari stadio).
- Riferimento visivo lecito: foto proprie dell'utente / Wikimedia Commons / confronto a occhio (mai ricalco o estrazione automatica da Google).

Vincoli: pipeline Dual-Tier (`assets/master/models/` + GLB web leggeri); budget totale ≤ 100 draw call; nessuna regressione determinismo/fisica.

Fatto quando:
- scatti giorno e sera su Stadio Provinciale, PalaIlio, Carcere, Cittadella della Salute / Sant'Antonio Abate e le 5 nuove chiese;
- conteggio triangoli per GLB, draw call e fps misurati con `?misura`;
- `npm run build`, `npm run build:hd` e `npm test` passano.

## Answer

### Cosa è stato fatto
- **7 modelli Blender** in `scripts/build-landmarks.py` (master `.blend` in `assets/master/models/`, GLB in `src/models/`; ora `-- nome` rigenera solo quelli indicati), misure e orientamento dalle impronte OSM (rettangolo minimo, facciata verso la strada più vicina):

  | GLB | triangoli | KB |
  |---|---|---|
  | `stadio-trapani` (tribuna coperta ovest, gradinata est, curva nord sulle impronte OSM, 4 torri faro) | 2284 | 176 |
  | `palailio-trapani` (pianta quadrata, vetrate a nastro, copertura piramidale ribassata) | 216 | 18 |
  | `annunziata-trapani` (facciata gotica con rosone e portale strombato, campanile, cupola della Cappella della Madonna) | 1344 | 104 |
  | `san-nicolo-trapani` (facciata barocca a due ordini, campanile) | 612 | 48 |
  | `san-domenico-trapani` (rosone trecentesco, cupola maiolicata) | 890 | 66 |
  | `san-pietro-trapani` (facciata neoclassica a ordine gigante, cupola su tamburo ottagonale) | 754 | 58 |
  | `sacro-cuore-trapani` (Via Fardella: facciata a capanna, tre portali, rosone, campanile) | 816 | 59 |

  Sostituiscono le scatole OSM (`hide`: centri degli edifici nascosti, al posto del raggio che allo stadio avrebbe nascosto anche edifici non coperti dal modello, cioè collisioni invisibili); le collisioni restano quelle OSM.
- **Landmark fusi per zona** (`src/landmarks.ts`): tutti i 20 GLB vengono portati al loro posto e fusi in 1 mesh per zona (centro storico a fette da 400 m, città + Casa Santa, Erice) con un solo materiale; tinta (Ligny), fari dal basso (`up`, `uy`) e luci serali (`glow`, fari dello stadio) stanno nei vertici. Prima ogni monumento era una draw call.
- **Carcere Pietro Cerulli**: muro di cinta da 6,5 m sul perimetro OSM `amenity=prison` con garitte negli angoli e varchi dove passano le strade, con collisioni; in una mesh sua visibile entro 1,2 km (`THREE.LOD`). I 40 edifici interni diventano edifici pubblici (niente negozi, serrande, tende o insegne) con tinte grigio-ocra.
- **Ospedale Sant'Antonio Abate**: come deciso nel piano niente modello Blender (pendio di 20 m sotto l'area): gli 11 edifici dell'area OSM `amenity=hospital` diventano edifici pubblici bianchi, più un'insegna con la croce rossa su Via Cosenza.
- **Campi sportivi in pendenza** (`src/places.ts`, effetto del ticket 68: 28 campi su 72 su un dislivello oltre 0,3 m, fino a 14 m a Erice): due triangoli sugli angoli lasciavano passare il terreno; dove il terreno non è un piano il quadrilatero si divide in celle da ~4 m che lo seguono. Il campo da calcio OSM dentro la pista dello stadio non si disegna più (due prati sovrapposti sfarfallavano), e la macchia spontanea non nasce più sui campi (`src/vegetation.ts`).

### Cittadella della Salute (dopo la revisione dell'utente)
Su OSM non c'è un'area con quel nome, ma i padiglioni ci sono, senza nome: il recinto sta **a est** di Viale della Provincia, non nel riquadro del ticket 56 (che era a ovest, nel quartiere di Via Sardegna). Lo conferma la piantina ufficiale ASP Trapani ([PiantinaCittadella](https://www.asptrapani.it/upload/asp_trapani/gestionedocumentale/PiantinaCittadella_784_10573.jpg)) ruotata di 90°: Viale della Provincia a ovest con l'ingresso, Via Cesarò a sud con l'uscita, Via Vecchia Martogna a nord; Tulipano è l'edificio a L su Via Cesarò e Giglio il blocco lungo a nord-ovest.
- Poligono `CITTADELLA` in `src/landmarks.ts` (12 vertici, 8 m dentro le strade) dentro `ISTITUTI`: i 47 edifici OSM interni (23 palazzi più annessi) diventano edifici pubblici color ocra come Palazzo Ulivo nella [foto Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Cittadella_della_salute.jpg). Altezze lasciate al LiDAR (quasi tutte 5–14 m).
- Il Palazzo Verde (Distretto, ingresso da Via Cesarò 125) non ha fonti sul colore né sulla posizione: non l'ho colorato di verde a caso.

### Stadio Provinciale (dopo la revisione dell'utente: "colori, e il campo è mezzo arancione")
Colori presi dalle foto Wikimedia Commons 2014–2016 (`Stadio polisportivo Trapani.JPG`, `Curva locali stadio Trapani.jpg`, `Curva nord Trapani.JPG`, `Finale B Trapani Pescara 2016.jpg`):
- gradinata est: seggiolini azzurri a 6 settori su alzate granata, con le scalette granata in mezzo, e muretto granata verso il campo;
- curva nord: alzate e seggiolini granata con blocchi bianchi nelle file centrali (la scritta TRAPANI) e muretto granata;
- tribuna: seggiolini granata; muri esterni più chiari, perché in ombra erano quasi neri;
- campo: dal 2015 è in sintetico e la pista non c'è più. `places.ts` ora disegna la pista dello stadio (`SINTETICO`) come erba fino alle tribune, con un campo regolamentare 65 × 105 m al centro.
- Le altre 3 piste d'atletica disegnano l'anello rosso attorno al prato (`ring`), non più come un quadrilatero intero sotto il prato: con 2 cm fra i due strati, da lontano il rosso poteva affiorare nel verde.

### Misure
- `?misura` (swiftshader, WebGL2; fps reali da misurare sul telefono):

  | punto | ticket 68 | ticket 67 | con revisione stadio e Cittadella |
  |---|---|---|---|
  | Fardella · Medio | 632k tri · 98 draw | 641k · 99 | 643k · 99 |
  | Villa Margherita · Medio | 677k · 83 | 685k · 86 | 685k · 86 |
  | Erice borgo · Medio | — | 605k · 77 | 605k · 77 |
  | Balio di sera · Medio | — | 677k · 86 | 677k · 86 |
  | Villa Margherita · Basso | — | 613k · 86 | (non arrivata: lo script si ferma a 900 s) |

  Strada facendo: con celle da 800 m Fardella vedeva 3 mesh di monumenti (102 draw); il centro intero e il muro del carcere nella mesh delle Mura portavano Villa Margherita a 704k e 692k triangoli; il muro del carcere visibile da 2,5 km a Fardella dava 100 draw.
- Scatti giorno e sera in `tmp-vista/t67/dopo`, `dopo2`, `dopo3` (stadio dall'alto con i fari accesi, PalaIlio, carcere, ospedale, 5 chiese dal lato della facciata).
- `npm run determinismo`: Chromium = WebKit, impronta invariata `040619f4272ab3a8` (Firefox non parte in WSL, come nel 68).
- Pilota SP31 (passa accanto al muro del carcere): 100% del percorso, salute 100, 0 urti, identico al 68.
- `npm run build`, `npm run build:hd` ✓; `npm test` 7/7 (difetti della rete 1050, invariati).

### Note
- I colori dei GLB escono dall'export glTF linearizzati due volte (`#fffbe8` diventa 1, 0,92, 0,62): `landmarks.ts` riconosce le luci con soglie che ne tengono conto.
- Orientamento delle facciate di San Nicolò, San Domenico e San Pietro scelto dalla strada più vicina: se una è girata dalla parte sbagliata basta cambiare `yaw` in `LANDMARKS`.
- Il campo multisport in pendenza a (2204, −1094) mostra ancora strisce: sono scarpate stradali che `level()` include, non il terreno; c'erano già prima.

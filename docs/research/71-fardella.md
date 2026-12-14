# Ticket 71, zona 3: Via Fardella e viali

Data: 2026-12-14. Zona: da Piazza Vittorio Veneto e Villa Margherita (x ≈ −950) a Piazza Martiri d'Ungheria (x ≈ 850), tra Via Livio Bassi e Via Virgilio (z −450..450). Fatta insieme alla parte "Via Fardella" del ticket 70 (colori dei palazzi).

Strade segnalate dall'utente: nessuna (14/12: "nessuna in mente"). Il confronto è stato fatto contro OSM corrente, foto e fonti pubbliche.

## Riferimenti

Foto scaricate solo come riferimento (non entrano nel gioco), in `tmp-vista/t71/ref/` (cartella esclusa da git).

| # | File Wikimedia Commons | Autore | Licenza | Data | Cosa mostra |
|---|---|---|---|---|---|
| 00 | [Trapani - Via Fardella - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Trapani_-_Via_Fardella_-_panoramio.jpg) | Andrea Albini | CC BY-SA 3.0 | 5/6/2016 | Piazza Vittorio Emanuele: asfalto, palme, palazzi crema |
| 02 | [Trapani - Via Giovanni Battista Fardella - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Trapani_-_Via_Giovanni_Battista_Fardella_-_panoramio.jpg) | Andrea Albini | CC BY-SA 3.0 | 4/6/2016 | Spartitraffico con **ficus** e marciapiede lastricato; facciate gialle e ocra |
| 03 | [Trapani - Via Fardella - Oratorio - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Trapani_-_Via_Fardella_-_Oratorio_-_panoramio.jpg) | Andrea Albini | CC BY-SA 3.0 | 21/6/2016 | Chiesa di Maria Ausiliatrice (salesiani), neogotica, ficus davanti |
| 04 | [Trapani - Via Giovan Battista Fardella - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Trapani_-_Via_Giovan_Battista_Fardella_-_panoramio.jpg) | Andrea Albini | CC BY-SA 3.0 | 1/7/2016 | Testa di Via Fardella con la statua di Vittorio Emanuele II in mezzo alla piazza |
| 05, 14 | [Trapani - Fontana Via Giovan Battista Fardella - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Trapani_-_Fontana_Via_Giovan_Battista_Fardella_-_panoramio.jpg) e [(1)](https://commons.wikimedia.org/wiki/File:Trapani_-_Fontana_Via_Giovan_Battista_Fardella_-_panoramio_(1).jpg) | Andrea Albini | CC BY-SA 3.0 | 1/7/2016 | Fontana del Tritone: vasca ottagonale, scoglio, cavalli marini, tritone |
| 07 | [Trapani - Piazza Vittorio Emanuele - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Trapani_-_Piazza_Vittorio_Emanuele_-_panoramio.jpg) | Andrea Albini | CC BY-SA 3.0 | 20/6/2016 | Il parcheggio della piazza e i palazzi a nord (pesca, crema) |
| 08 | [Trapani - Monumento Vittorio Emanuele II - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Trapani_-_Monumento_Vittorio_Emanuele_II_-_panoramio.jpg) | Andrea Albini | CC BY-SA 3.0 | 5/6/2016 | La statua: tre gradoni ottagonali, piedistallo di marmo con lapide, corona di bronzo |
| 09 | [Monumento caduti trapaniTP.jpg](https://commons.wikimedia.org/wiki/File:Monumento_caduti_trapaniTP.jpg) | Sicilarch | CC0 | 9/6/2022 | Monumento ai Caduti: gradoni, gruppo in bronzo, pilastro, tripode; Questura dietro |
| 12 | [Sunrise at street in Trapani, Sicily (Italy) - panoramio (4).jpg](https://commons.wikimedia.org/wiki/File:Sunrise_at_street_in_Trapani,_Sicily_(Italy)_-_panoramio_(4).jpg) | Tommie Hansen | CC BY 3.0 | 15/9/2013 | Via Fardella da Piazza Vittorio Emanuele verso Monte Erice: filare di **ficus** sullo spartitraffico, palazzo liberty in mattoni |

Fonti testuali:
- OpenStreetMap (ODbL), scaricato da Overpass il 14/12/2026: strade con id e tag (`tmp-vista/t71/osm71.json`), nodi `historic=memorial` 1211824569 (Vittorio Emanuele) e 5409516225 (Caduti), area `amenity=fountain` 561245814 (Fontana del Tritone), edificio 128961188 (Maria Santissima Ausiliatrice), filari `natural=tree_row` `leaf_type=broadleaved` lungo Via Fardella.
- La Sicilia, [BRT in centro a Trapani](https://www.lasicilia.it/news/attualita/3058093/brt-in-centro-a-trapani-traffico-e-parcheggi-mettono-in-crisi-commercianti-e-residenti.html) (luglio 2026) e [Distretto urbano del commercio](https://www.lasicilia.it/news/attualita/3053707/distretto-urbano-del-commercio-il-sindaco-di-trapani-rilancia-il-centro-storico-ma-il-brt-scatena-la-polemica.html): dal 2026 c'è una corsia preferenziale del BRT in resina su Via Fardella, Mattarella, Pepoli, Palermo e Marconi.
- Google Maps è servito solo a capire dov'erano i luoghi. Nessuna immagine Google è stata salvata o ricalcata.

## Punti riconoscibili della zona

| # | Luogo | Posizione nel gioco | Prima | Dopo |
|---|---|---|---|---|
| 1 | Monumento a Vittorio Emanuele II | (−702, 35), nodo OSM | assente | modello Blender `statua-ve2-trapani.glb` (268 tri), con collisione |
| 2 | Fontana del Tritone | (−691, 104), area OSM | assente | `tritone-trapani.glb` (376 tri), vasca ottagonale da 20 m con bordo solido |
| 3 | Monumento ai Caduti (Piazza Vittorio Veneto) | (−900, 74), nodo OSM | assente | `caduti-trapani.glb` (252 tri), con collisione |
| 4 | Chiesa di Maria Santissima Ausiliatrice | (−476, 72), edificio OSM | scatola marrone | `ausiliatrice-trapani.glb` (532 tri): campanile a vela, portale ogivale con lunetta blu, finestre ogivali sui fianchi |
| 5 | Spartitraffico di Via Fardella | x −650..690 | palme (ticket 35) | ficus a chioma tonda, ~7 m l'uno dall'altro (6 ciuffi e 2 rami invece di 12 e 4, per stare nel budget); le palme restano su Corso Mattarella e in piazza |
| 6 | Parcheggio di Piazza Vittorio Emanuele | x −780..−640, z −80..0 | c'è già (corsie OSM) | invariato |
| 7 | Villa Margherita | | ticket 66 | invariato |
| 8 | Sacro Cuore | | ticket 67 | invariato |
| 9 | Facciate di Via Fardella | | palette pallida e uniforme | palette dalle foto (sotto) |
| 10 | Multipiano di Piazza Martiri d'Ungheria | (812..849, −93..−44) | corsie del tetto a terra dentro l'edificio | tolte (sotto) |

Non fatti, per le prossime sessioni:
- Palazzo delle Poste (liberty) e Palazzo D'Alì in Piazza Vittorio Veneto: stanno al confine con il centro storico, vanno nella zona 1.
- Fontana di Piazza Martiri d'Ungheria (OSM 714028960): mancano foto con licenza libera.
- Corsia del BRT: OSM non ha né la corsia né il lato, e mancano foto della corsia finita. Servono le foto dell'utente.

## Strade

Controllo automatico (`node tmp-vista/t71/strade.mjs`) su tutte le way carrabili OSM della zona, confrontate con la rete del gioco:

| Controllo | Esito |
|---|---|
| Way OSM senza strada nel gioco | nessuna |
| Sensi unici diversi da OSM | nessuno |
| Strade che entrano negli edifici | il parcheggio sul tetto del multipiano (65 campioni su 65, tutto dentro l'edificio) e 7 passi carrai (5 aggiunti su OSM il 25/08/2026) che finiscono dentro i cortili per pochi metri (accettabile) |

Correzioni:

| Way OSM | Cosa era sbagliato | Fonte | Correzione |
|---|---|---|---|
| 327481532, 327481534, 1464316358 | Corsie del parcheggio sul tetto del multipiano (`layer=1`, `service=parking_aisle`). Nel gioco stavano a terra, dentro un edificio di 4,4 m | OSM, tag `layer` | `fetch-osm.mjs` salta le strade sopra il suolo che non sono ponti. In `fardella.json` sono state tolte le strade 1251 e 1252 (il resto è identico) |

Una tabella di correzioni per way id non è servita: l'errore era una regola dello scarico, non un dato OSM sbagliato. Va aggiunta quando un dato OSM sarà proprio sbagliato.

## Colori delle facciate (ticket 70, Via Fardella)

Campioni presi dalle foto (`tmp-vista/t71/campiona2.mjs`: media dei pixel tra il 60° e il 90° percentile di luminanza, così restano fuori finestre e ombre). Delle foto è tenuta la tinta, la luminosità è riportata a quella di un intonaco al sole (le foto GoPro sono sottoesposte):

| Foto | Campione | In palette |
|---|---|---|
| 02 Fardella | ocra `#be9965` | `#e2bd80` |
| 02 Fardella | giallo paglia | `#e8d690` |
| 04 Piazza Vittorio Emanuele | crema neoclassico `#cfc0a4` | `#e3d3b4` |
| 05/14 palazzi a sud della piazza | beige ocra `#95846c` | `#dcc39f` |
| 12 Fardella ovest | mattone `#6e4932` | `#c08866` (1 su 12) |
| 12 Fardella ovest | rosa antico `#705a5d` | `#d9b0aa` |
| 00 piazza nord | crema giallo `#b0a784` | `#dcd1a5` |
| 08 palazzi anni '60 | bianco caldo `#e8dfbf` | `#eee8d8` |
| 03 Ausiliatrice | crema `#a29483` | `#e3cfb7` (anche nel modello) |

Restano 4 tinte di prima: `#e6dccb`, `#cfc9bd` (cemento), `#e3b49a` (salmone, foto 07). La palette `FACADES_NEW` vale per tutta la città nuova (x −1000..1200).

## Misure

`?misura` (swiftshader, WebGL2, Medio; fps reali da misurare sul telefono):

| punto | ticket 67 | primo giro 71 | finale 71 |
|---|---|---|---|
| Fardella | 643k tri · 99 draw | 708k · 99 | 667k · 99 |
| Villa Margherita | 685k · 86 | 695k · 87 | 688k · 87 |
| Erice borgo | 605k · 77 | 605k · 77 | 605k · 77 |

Al primo giro i ficus (circa 1150 triangoli l'uno, contro i circa 300 di una palma) portavano Fardella oltre il budget di 688k. Ora il ficus ha 6 ciuffi e 2 rami: vale anche per i ficus delle ville. A Villa Margherita restano +3k: sono i quattro monumenti (~1,4k triangoli in tutto, disegnati due volte, anche per le ombre). Il valore è al limite del budget, senza margine.

## Scatti

- Prima: `tmp-vista/t71/prima/`. Dopo: `tmp-vista/t71/dopo/`, `dopo2/` (colori dei modelli corretti), `dopo3/` (palette).
- Mappe dall'alto con le way OSM sovrapposte: `tmp-vista/t71/fardella-tutta.png`, `piazza-ve.png` (`node tmp-vista/t71/mappa.mjs x0 z0 x1 z1 nome [osm]`).

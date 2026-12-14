# Mappa: Inzaiamo v1

Labels: wayfinder:map

## Destination

La spec della **v1 giocabile** di Inzaiamo (takedown stile Burnout in città italiane reali, browser + PWA mobile-first), con ogni scelta tecnica e di design decisa e pronta da implementare.

## Notes

- Prodotto e vincoli: `PRODUCT.md`; decisioni fisse: `CLAUDE.md`; brief originale: `PROMPT.md`.
- Scheletro esistente: `src/` (guida libera su Via Fardella, Jolt, three WebGPU→WebGL2, fisica fissa 60 Hz).
- Skill da consultare per ticket: `game-feel` (guida, crash), `threejs-performance` e `webgpu-threejs-tsl` (grafica), `blender-core`/`blender-export-pipelines`/`blender-game-optimization`/`glb-web-export` (pipeline città e auto), `impeccable` (HUD, menu, mondo visivo), `research`, `prototype`, `grilling`, `domain-modeling`.
- Preferenze: mobile-first (telefono medio, orizzontale), comandi rimappabili, sicuro per daltonici, IT+EN, hosting Cloudflare.
- Fisica: skill `jolt-driving` (installata) per tutto ciò che tocca veicoli e collisioni.

## Decisions so far

<!-- una riga per ticket chiuso: [titolo](issues/NN-slug.md): sintesi -->

- [Rapier vs Jolt alla guida](issues/01-rapier-vs-jolt.md): **Jolt**, con aiuti arcade che lo fanno guidare come Rapier (sterzata, spinta, derapata senza testacoda); WASM 0,92 contro 1,66 MB, ~2,4× meno CPU. Determinismo tra dispositivi diversi da verificare nel netcode.
- [Grafica AAA su mobile](issues/04-grafica-aaa-mobile.md): un solo codice TSL, preset Basso/Medio/Alto con risoluzione dinamica; prima IBL + clearcoat, poi bloom/LUT, asfalto bagnato da materiale. Dettagli in `docs/research/04-grafica-mobile.md`.
- [Pipeline città](issues/02-pipeline-citta.md): città generata in codice e cotta in GLB a riquadri (~256 m) con gltfpack; Blender solo per l'arte; budget ≤300k triangoli e ≤100 draw call. Confronto pratico dei generatori nel ticket 10. Dettagli in `docs/research/02-pipeline-citta.md`.
- [Netcode multiplayer](issues/07-netcode.md): Durable Object autoritativo per stanza con Jolt a 60 Hz, predizione della propria auto + snapshot; Jolt npm senza flag deterministico ma stesso `.wasm` ovunque (da verificare nel ticket 11); serve una build propria di Jolt per stare nei 128 MB di Workers. Dettagli in `docs/research/07-netcode.md`.
- [Peso di avvio](issues/09-peso-avvio.md): obiettivo ≤ 5 s / ≤ 800 KB su Slow 4G (oggi ~1,18 MB, 7,5–9 s); avvio in parallelo, WASM separato, cache-first sugli asset con hash, schermata di caricamento. Dettagli in `docs/research/09-peso-avvio.md`.
- [Sistema danni](issues/05-danni-auto.md): barra della salute (a zero = crash e ripartenza, takedown se è un rivale), guida invariata; morph target per zona + 2-3 pezzi staccabili; rallentatore come replay delle pose.
- [Loop di gioco v1](issues/06-loop-di-gioco.md): Trapani con 3 percorsi (Via Fardella, lungomare e porto, salita SP31 funivia → Erice); guida libera + gara a takedown + time trial, 12 eventi a stelle, boost alla Burnout, traffico leggero, 3 auto; terreno TINITALY per la salita.
- [blender-mcp da WSL](issues/03-blender-mcp.md): collegato; server MCP su Windows lanciato da WSL, Blender solo su localhost, telemetria spenta; percorsi WSL in Blender come `//wsl.localhost/Ubuntu/...`.
- [Mondo visivo e HUD](issues/08-mondo-visivo.md): lo standard del genere (scelta dell'utente); corsivo Saira bianco, un colore per città solo su forme; tachimetro ad arco al centro, comandi negli angoli; sistema in `DESIGN.md`.
- [Determinismo tra browser](issues/11-determinismo-browser.md): Chromium, Firefox e WebKit identici al bit su 20 s di guida con collisioni (`npm run determinismo`); niente da cambiare ora; resta da verificare su telefoni ARM reali prima del netcode.
- [Generatori di città](issues/10-confronto-generatori-citta.md): resta `city.ts` (15k triangoli, 3 draw call, 29 KB); OSM2World pesa 80 volte tanto e non fa né tetti (mancano i dati) né incroci; Blosm free non aggiunge niente. Da OSM2World si prendono gli alberi (filare di Via Fardella) come InstancedMesh. Prototipo sul branch `wayfinder/10-generatori-citta`.
- [Marciapiedi fisici](issues/12-marciapiedi-fisici.md): il rollio di 61° sul cordolo veniva dalla sfera di contatto delle ruote del kit; con il tester a raggio (impostato in `car.ts`, kit invariato) 4-6°, guida sul piano identica. Marciapiedi ora solidi, determinismo confermato.
- [Dati e licenze per il realismo](issues/13-dati-e-licenze.md): LiDAR MASE 2 m (DTM e DSM, **CC BY 4.0**) copre Trapani e Casa Santa, non Erice né la SP31 → altezze degli edifici dall'nDSM in città, TINITALY sul monte; ESA WorldCover (CC BY 4.0) e Sentinel-2 per il territorio; scartati il mosaico EOX (NC) e le ortofoto SITR (©AGEA). 33 GeoTIFF (11 tessere × DTM, DSM First, DSM Last) scaricati via API in `~/dati/lidar-trapani/`; crediti pronti nel ticket.
- [Materiali CC0](issues/14-materiali-cc0-ktx2.md): grana di asfalto, suolo, roccia e lastre da una texture di dettaglio CC0 (ambientCG) che modula i colori ai vertici; draw call e triangoli invariati, +205 KB, ~2,8 MB di VRAM; niente KTX2 finché le texture sono due. Branch `wayfinder/14-materiali`, da unire dopo il commit della salita.
- [Luce siciliana](issues/15-luce-siciliana.md): sole di tardo pomeriggio da ovest-sudovest (26°, caldo), cielo velato, una sola foschia, AO cotta nelle facciate; resta Neutral (AgX ingrigisce); LUT e bloom rimandati alla RenderPipeline con i preset. Branch `wayfinder/15-luce` sopra il 14.
- [Pali e arredo che si rompono](issues/26-pali-distruttibili.md): lampioni fuori dal compound statico, urto rilevato nel passo fisso su griglia 20 m; cadono lungo la direzione d'urto ruotando la matrice dell'istanza, rallentano l'auto dell'8% senza togliere salute e tornano su a fine gara o ripartenza. Determinismo identico al bit tra Chromium/Firefox/WebKit (`REF` `b5f0913a3b229bb9`).
- [Territorio](issues/16-territorio.md): tinta reale Sentinel-2 (1 maggio 2025, `terreno-s2.jpg` 81 KB) + biomi ESA WorldCover 10 m (`terreno-wc.png` 51 KB) campionati in TSL su terreno e fondale, rocce calcaree stratificate sulle scarpate della SP31 e falesie di Erice, crediti aggiunti; sul monte resta TINITALY (il LiDAR 2 m è < 25 m su 10/11 tessere e serve per il ticket 17). Draw call e triangoli invariati, +1,4 MB VRAM.
- [Draw call in salita sotto le 100](issues/22-draw-call-salita.md): `BatchedMesh` + riquadri allargati (`640 m` terreno con pool fisso da 20 celle fitte, `750 m` edifici, `380 m` strade in salita, `450 m` dettagli, 1 `BatchedMesh` per arredo instanziato) con frustum culling per cella/istanza invariato; draw call da `150–183` a `18–22` su WebGL2 (`49–78` su WebGPU), resa visiva identica, `+5,6 KB` JS gzip, `npm test` 5/5. Ripreso il 2026-12-07 (22 bis, dopo M1–M5): su WebGPU i riquadri contigui visibili in una chiamata sola (`mergeContiguousCells`) e insegne/tende per sagoma; `52–85` draw call WebGPU su tutti i 15 punti a Ultra (prima `76–175`), WebGL2 invariato, scatti identici al pixel.
- [Edifici veri](issues/17-edifici-veri.md): altezze reali dall'nDSM LiDAR MASE 2 m su 1526 edifici (97% centro storico, 93% Fardella, 36% Casa Santa; crediti CC BY 4.0 aggiunti), 4 stili per quartiere in `facades.ts` (Fardella, centro storico in tufo con portoni ad arco e marcapiano, Casa Santa residenziale, borgo di Erice in conci) e tetti a falde in coppi siciliani su tutti gli 844 edifici di Erice; draw call invariate (`18–22`), max `26,3k` tri/riquadro (`≤ 30k`), `+2 KB` JS gzip, `npm test` 5/5.
- [APK HD via Capacitor](issues/27-apk-hd-capacitor.md): una sola codebase Three.js + Jolt con pipeline asset Dual-Tier (`web` vs `hd`, master in `assets/master/`), layer piattaforma `src/platform.ts` (storage, haptics, lifecycle, assetUrl) e preset grafici scalabili `src/graphics.ts` (`auto`/`low`/`medium`/`high`/`ultra`); packaging Capacitor in Fase 2–3 dopo il completamento su browser.
- [Vegetazione mediterranea](issues/19-vegetazione.md): `src/vegetation.ts` con 5 specie sui versanti di Monte Erice e Martogna (pini a ombrello, cipressi, ulivi, macchia, agavi) da ESA WorldCover (`terrain.wcAt`) + verde Sentinel-2, in 2 `BatchedMesh` (3D vicino entro `360 m` + impostor opachi fino a `2 km` scalati dal preset grafico); `+0..+3` draw call su tutti i punti fissi (`17–24` totali su WebGL2), `+3,73 KB` JS gzip, `0 KB` asset extra, `npm test` 5/5. Milestone 4 della città realistica: 10 specie con normali sferiche, vento e controluce TSL, alberi OSM con specie, filari sul Lungomare, parchi, aiuole e prati (`docs/prompt-citta-realistica.md` sezione 6).
- [Arredo e segnaletica italiana](issues/21-arredo-segnaletica.md): `src/signage.ts` con atlante vettoriale `1024×1024` (D.P.R. 495/1992, art. 5 L. 633/1941) condiviso nello stesso `BatchedMesh` e materiale TSL dei lampioni (pali metallici + facce retroriflettenti di sera), guardrail metallici W-beam con paletti e catadiottri sui tratti a valle della SP31 nella mesh grafica delle strade in salita, linee di arresto agli incroci urbani; **+0 draw call** su tutti e 6 i punti fissi, `+4,99 KB` JS gzip, `0 KB` immagini extra, `npm test` 5/5 (`difetti della rete: 2410` invariati).
- [Costa e lontano](issues/20-costa-e-lontano.md): mare TSL multi-scala turchese/blu raccordato con `farSea` (`55 km`), 3 Egadi scolpite unite in 1 mesh (`-2` draw call, foschia reattiva `hazeColor`), HLOD vista da Erice con falce di Trapani (edifici LiDAR), Saline di Trapani colorate (vasche rosa/turchesi/ocra/sale + 4 mulini) e costa verso sud; **`-1` draw call in città (`22 / 15`), `+0` su SP31/Erice (`23–25`), `-6k..-13k` triangoli**, `+2,68 KB` JS gzip, `0 KB` asset extra, `npm test` 5/5.
- [Landmark in Blender](issues/18-landmark-blender.md): 7 nuovi GLB generati in Blender 5.2 (`scripts/build-landmarks.py`, `5.848` tri totali, ciascuno `≤ 2,4k` tri): Castello di Venere, Torri del Balio, Real Duomo di Erice + Torre Campanaria, Porta Trapani, Cattedrale di San Lorenzo, Collegio dei Gesuiti e Stazioni Funivia, più grana pietra/tufo TSL su tutti i landmark (compresa Torre di Ligny) e Funivia Trapani–Erice con 10 piloni, 2 funi e 16 cabine rosse/argento animate (`16–31` draw call totali su WebGL2, `+1,71 KB` JS gzip, `npm test` 5/5). Milestone 5 della città realistica: Purgatorio, Sant'Agostino, Badia Nuova, Palazzo Senatorio + Torre dell'Orologio, Mura di Tramontana solide, San Lorenzo e Gesuiti riposizionati sulle impronte OSM, fari architetturali di sera e master `.blend` in `assets/master/models/`.
- [Auto del gioco](issues/23-auto.md): 4 auto ispirate a modelli reali con nomi inventati e senza marchi: Fuat (bilanciata, GLB costruito in Blender), Porcedes (veloce, armor 1,12), Masuki (4x4, 0,80) e Tanky (berlina, 0,85) da Meshy → Blender con script riproducibili `scripts/optimize-*.py`; ≤ 13,3k tri e ≤ 1 MB ciascuna, caricate solo se scelte; vetri separati, `dentCar` e fisica `TUNE` invariati, profilo audio per auto.
- [Triangoli neri nel cielo su WebGPU](issues/24-triangoli-neri-webgpu.md): era il cielo scartato sul far plane per 1 ULP (z = w) sulle GPU mobili; ora z = 0,9999 w, niente depth test, cubo dentro `camera.far`. Confermato sul telefono.
- [Feeling di guida](issues/31-feeling-di-guida.md): sterzo al 90% in ~150 ms (prima fino a 517), frenata 32 m, camera senza ritardo e più vicina, linee di velocità col boost; sul telefono da 35–44 a 60 fps: il limite era l'HUD ridisegnato a ogni frame, non la scena 3D (misura automatica `?misura`). Banco di guida `scripts/guida.mjs`.
- [Incroci inclinati](issues/33-incroci-inclinati.md): sulle strade ripide gli incroci sono piani inclinati (pendenza presa dalle strade, al più 16%, 12% di traverso alle bocche), piano comune per gli incroci vicini, piatti quelli a cuneo; anti-ribaltamento a terra oltre 15°. SP31: in discesa a 108 km/h nessun urto, in salita uno da 10 g a Sant'Anna sud (residuo noto); difetti della rete 2344.
- [IA avversaria](issues/28-ia-avversaria-traffico.md): rivali come auto Jolt vere (stessa fisica del giocatore) con un pilota: profilo del giro, sorpassi a corsia libera, contromano schivato, spinte e speronate sul giocatore, corsia chiusa davanti al suo boost, takedown con le regole di `car.ts`, elastico sui rettilinei; fuori gara fuori dalla fisica. Telefono 52–77 fps in gara; determinismo identico con la gara; niente traffico nelle prove a tempo. Traffico agli incroci nel ticket 34.
- [Grafica della città](issues/32-grafica-citta.md): confronto con foto reali (Commons, solo riferimento) sui 15 punti fissi e 10 migliorie di materiale e luce: sole più contrastato e ambiente dal rimbalzo caldo (`reflectSky` per le vernici), pietra calda e opaca, asfalto rattoppato, intonaco vissuto (chiazze, scrostature, umidità, colature, condizionatori), Erice a bozze di calcare, chiome a ciuffi; draw call invariate, max 688k triangoli, +0,9 KB JS. `?misura` misura i punti pesanti per preset. Fuori: Casa Santa (dati OSM), Mura di Tramontana, palme, bloom/LUT/AO.
- [Tramonto](issues/36-tramonto-troppa-luce.md): il cielo rosso-viola era troppo scuro per l'utente → sole a 1,5° sulle Egadi con l'aria di prima (azzurro-verde in alto, giallo, arancio-rosso sull'orizzonte, come il suo screenshot), mare che riflette il cielo, luce d'ambiente da un altro cielo (`envSky`) così l'asfalto resta grigio. Base del ciclo del giorno (ticket 46).
- [Tornanti in salita](issues/37-curve-strette.md): i vuoti e le falde in corsia venivano dalle rampe parallele della SP3 (7-9 m) sovrapposte a quote diverse; SP3 a 6,5 m, muri di sostegno in pietra dove la scarpata non ci sta, riga di bordo lungo i muri, pendenza limitata sul bordo interno (punta dei tornanti quasi in piano). Difetti della rete 2346 → 1801. Restano gli incroci ripidi di Erice e Casa Santa.
- [Città fedele alla mappa](issues/49-citta-fedele-mappa.md): da 3227 a 18 980 edifici, presi dal LiDAR su tutta la zona coperta e da Microsoft Building Footprints (ODbL) dove il LiDAR non arriva; Google Maps non usato. Collisioni a celle (la mesh unica esauriva i 128 MB di Jolt), niente fondi sotto terra, palazzi spenti oltre la nebbia. Funivia ai capi della linea OSM (valle 318 m più in basso). Strade OSM tutte presenti, ma larghezze non fedeli → ticket 51.
- [Strade larghe come quelle vere](issues/51-strade-larghezze-vere.md): larghezza da `width` o da corsie × 3,25 m più la sosta. Nel centro storico la strada sta nel corridoio fra le facciate: vicoli di 4–6 m senza marciapiedi (prima 7 m) e 217 edifici recuperati. Casa Santa abitata (marciapiedi, lampioni, sosta); traffico e gare sui viali (`v`). Difetti della rete 1801 → 1665, piloti al 100%. Scatti prima/dopo e `?misura` sul telefono non fatti.

- [Semafori che si rompono](issues/44-semafori-come-pali.md): semafori e cartelli su palo nel sistema dei lampioni (+0 draw call, −8% di velocità, niente salute persa); il semaforo a bandiera cade intero e si appoggia sulla lanterna. `REF` `8d9e00cd3859714d`.
- [Auto in sosta dinamiche](issues/45-auto-in-sosta-fisica.md): un corpo statico per auto che diventa dinamico (1000 kg) a mezzo metro dal giocatore e torna statico quando dorme, al più 6 insieme. A 60 km/h il salto di velocità è 8,7 m/s contro i ~16,7 di un muro (meno salute persa). `resetProps` le rimette a posto. fps sul telefono da misurare.
- [Negozi](issues/47-negozi-nomi-e-distribuzione.md): 24 attività inventate (8 tipi × 3) in un atlante 2048×1024. Le file di farmacie venivano dagli edifici OSM taggati, con insegna e croce su ogni campata: ora un'insegna per POI o edificio. Mai lo stesso tipo entro 16 m, farmacie ad almeno 150 m l'una dall'altra, un'insegna ogni 20 m sui viali. Farmacie da 114 a 14, coppie vicine dello stesso tipo da 702 a 1.
- [Caratteristiche delle auto](issues/41-caratteristiche-auto.md): `setSpec` con resistenza, punta (giri del motore) e scatto (guadagno di velocità scalato: lo 0-100 è limitato dalle gomme). Fuat 222 km/h e 3,65 s; Porcedes 239 e 3,17 (fragile); Masuki 201 e 3,82; Tanky 212 e 4,10. Nel garage con barre e numeri. Valori decisi senza l'utente.
- [Audio](issues/29-audio.md): v1 ibrida: urti registrati CC0 per ogni tipo, terza serie da uno scuolabus vero distrutto (12 file, ~120 KB), motore C registrato (Supra al banco, 10 loop, 49 KB) su tutte le auto con timbro per auto; rivali in sintesi. Bus motore/effetti con volumi nel menu, ducking negli urti, 3 rivali in stereo, rotore dell'elicottero; CPU su PC 6% in guida libera, ~10% in gara; resta la misura sul telefono (`/audio.html`).
- [Partenza con countdown](issues/40-partenza-countdown.md): dal menu o dal portale si va in griglia (2 per fila, 8 m, giocatore in terza fila), 3-2-1-VIA in passi fissi con cifre grandi, bip e vibrazione. Auto al freno a mano (il freno da fermo è la retromarcia); gas solo nell'ultimo mezzo secondo = +30 boost. Anche nelle prove a tempo. `REF` `8402ce6c4c45cca6`.
- [Ciclo del giorno](issues/46-ciclo-del-giorno.md): mattina (nuova), pomeriggio, tramonto e sera si susseguono col tempo di gioco, 4 minuti per momento (16 per un giorno): luce, cielo, foschia e bagnato interpolati, cupola notturna in dissolvenza, PMREM riscritto nello stesso target ogni ~12 s solo durante le sfumature. Nel menu CIELO salta al momento dopo, CICLO DEL GIORNO sì/no. fps sul telefono da misurare.
- [Elicottero della caserma](issues/48-elicottero-caserma.md): solo in guida libera, contro il varco sul muro di Corso Mattarella (intonaco chiaro, senza lesena) si entra nella Caserma Giannettino; fermi accanto all'elicottero si sale. Volo arcade con i comandi dell'auto (gas avanti, sterzo vira, boost sale, freno a mano scende), tetto 950 m, R o menu per atterrare sulla strada più vicina o in caserma. Modello in codice, rotore sintetizzato (ticket 29); da provare sul telefono.
- [Replay](issues/39-replay.md): nel rallentatore dello schianto tornano indietro anche traffico, rivali e auto in sosta spostate (prima restavano dove sono adesso e l'auto urtata spariva).
- [Incroci ripidi nell'abitato](issues/50-incroci-ripidi-abitato.md): muri di sostegno (riporto 8:1, scavo a muro fino a 3 m poi 1:2), muri a piombo sotto i bordi sospesi, parapetti in pietra sui riporti oltre 1,5 m. Rete da 1665 a 884 difetti, oltre 2 m da 83 a 10 (3 nell'abitato, ticket 52); piloti al 100%; `REF` `80c1e54b2ce97f44`.
- [Logo Inzaiamo e graffiti in città](issues/53-logo-e-graffiti.md): ritaglio riproducibile (`scripts/build-logo.mjs`) senza la scritta "ARCADE STREET RACING 90S EDITION" nel graffito, master HD in `assets/master/logo/`, asset web `126,4 KB` (`logo.webp` + `graffiti-atlas.webp`), icone PWA e `manifest.webmanifest` aggiornati, schermata di avvio `#splash` bilingue e logo in testa al menu; 6 graffiti (`src/graffiti.ts`: solo muri naturalmente vuoti — 2 campate muro di cinta Via Montalto/Mattarella, 3 muri di cinta reali Lungomare/Isola Zavorra/Via Libica, 1 muro di sostegno in scavo su Via Argenteria, mai palazzi residenziali/centro storico/monumenti) in 1 `BatchedMesh` TSL con usura spray (`+0` draw call fuori vista, `+1` max in vista); `npm test` 7/7 (fps hardware su telefono fisico con `?misura` da confermare su dispositivo).
- [Menu in stile arcade](issues/54-menu-stile-arcade.md): layout «Pit Wall Arcade» (scelta utente Bozza C con pulsante **CORRI** / **RACE**): topbar continua con logo, stelle e tab inclinati (`GARE`, `GARAGE · <auto>`, `OPZIONI`, `COMANDI`), lista numerata `01..05` con telemetria KPI live e scena 3D viva con `menuCam`, navigazione tastiera (`↑↓`/`←→`/`Invio`/`Esc`) e suoni Web Audio (`audio.ui` su bus Effetti), tutte le voci del ticket 25 in IT+EN; zero `backdrop-filter`, 0 mutazioni DOM idle in menu, draw call `?misura` 79–95 invariati, `DESIGN.md` aggiornato, scatti mobile `844×390` e desktop `1280×720` verificati, `npm test` 7/7 (fps hardware su telefono fisico con `?misura` da confermare su dispositivo).
- [Città più realistica](issues/56-citta-piu-realistica.md): censimento completo con 10 scatti e Overpass live (`21` benzinai, `2` stadi + `84` campetti non scaricati, `64` chiese di cui `6` in Blender, carcere con serrande negozi, `0` tag `building:colour`/`roof:colour` su OSM, `81,7%` città appiattita da `LIFT = 25`), verifica legale Mapillary (CC BY-SA: no texture, sì metadati verso OSM); report in `docs/research/56-citta-piu-realistica.md` e 5 ticket task confermati dall'utente (`66` luoghi OSM, `67` landmark Blender, `68` altimetria LiDAR DTM 2 m + `LIFT = 4 m`, `69` centro storico, `70` palazzi e colori; spiagge nel `58`).
- [Luoghi procedurali da OSM](issues/66-luoghi-osm-benzinai-campetti-ville.md): `scripts/fetch-osm.mjs --places` + `src/places.ts` (1 `BatchedMesh` TSL con `glow` serale, **`+1` draw call esatta**, `+4,1 KB` JS gzip, 0 asset extra): **21 benzinai** (4 livree inventate, pensiline aperte LED al posto delle scatole `building=roof`, pompe e totem), **72 campetti sportivi** (Campo CONI con pista rossa sul Lungomare, 29 calcio, 9 tennis, 9 padel, 4 basket, multisport), **Villa Margherita** (24 sentieri OSM, fontana, muretto/pilastri, ficus/palme fitti) e **Villa Pepoli**; rimossi **45 falsi edifici LiDAR/MSFT** da parchi/ville/campetti (chiome ficus scambiate per palazzi, filtro aggiunto in `build-edifici-lidar.mjs`); scatti giorno/sera verificati, `npm test` 7/7 (fps hardware su telefono fisico con `?misura` da confermare su dispositivo).
- [Altimetria urbana (LiDAR DTM 2 m + LIFT 4 m)](issues/68-altimetria-urbana-lidar-lift4.md): DTM LiDAR 2 m fuso in `dem.bin` (+0 KB, riproducibile da TINITALY riscaricato) e `LIFT` 25 → 4 m. Il LiDAR mostra che TINITALY gonfiava la fascia urbana di 6–10 m: Casa Santa 18,8 m, Stadio 18,5, Cittadella 14,2, Annunziata e Carcere restano in piano. Strade in salita da 139 a 261 km; stazioni degli incroci inclinati dal limite di piega (3 cm) invece che ogni 1,5 m, così triangoli inquadrati ≤ 674k, `?misura` +2 draw call (98), avvio +3–8%, `salita.bin` 473 KB. Auto in sosta, semafori e linee di arresto anche in salita. Difetti della rete 884 → 1050 (stessa gravità, 4,0 per km contro 6,4); pilota SP31 100%, Casa Santa 59% per l'inversione a U fragile in fondo a Via Pizzo Roccazzo; Firefox non verificato (SIGSEGV in WSL). `REF` `040619f4272ab3a8`.
- [Landmark Blender Casa Santa e chiese](issues/67-landmark-stadio-carcere-cittadella-chiese.md): 7 GLB (Stadio Provinciale con torri faro accese di sera, PalaIlio, Annunziata, San Nicolò, San Domenico, San Pietro, Sacro Cuore; 216–2284 triangoli) e tutti i 20 landmark fusi in 1 mesh per zona (fari, tinta e luci nei vertici). Carcere: muro di cinta 6,5 m con garitte (LOD 1,2 km), edifici interni pubblici; ospedale Sant'Antonio Abate: edifici pubblici bianchi + insegna (niente modello: pendio di 20 m). Campi sportivi in pendenza dal 68 (28 su 72) ora seguono il terreno. `?misura` Fardella 99 draw / 641k, Villa Margherita 86 / 685k; `REF` invariato. Revisione dell'utente: Cittadella della Salute trovata dalla piantina ASP a est di Viale della Provincia (47 edifici OSM senza nome → pubblici ocra, Palazzo Verde non colorato per mancanza di fonti); stadio ricolorato dalle foto Commons (gradinata azzurra su granata, curva granata con TRAPANI bianco) e campo in sintetico senza pista; Fardella 643k / 99 draw.
- [Zero traffico nelle strade strette](issues/64-traffico-no-strade-strette.md): traffico solo su sensi unici da 7 m e doppi sensi da 8 m (fuori i vicoli del centro, la SP3 e Via Erice), componente fortemente connessa più grande (122 km su 142), minirotonde unite in un nodo, urto del giocatore entro 8 m invece di 20, e chi non ha viali vicini aspetta sotto terra. Centro: auto su strade strette dal 63% all'1,8% dei campioni, incastri 5 → 0, ferme 17% → 0%, 37 → 45 km/h. `REF` `f0c6226f636747eb`.
- [Rivali più veloci](issues/65-rivali-piu-veloci.md): `SKILL` 55–62 m/s (erano 43–47) e aderenza 12–14, auto dei rivali con punta ×1,15 e spinta ×1,1, frenata 9, tornanti 22 km/h, elastico da −8% a −4%. Sul banco il pilota automatico passa da 1° con rivali a 100–400 m a 3° con rivali addosso; nel centro i rivali toccano i muri il doppio. Sfida confermata dall'utente (14/12). `REF` `a7da9ddf84941999` (poi `120b285d9b2ca5bd` col ticket 71).

## Not yet specified

- **Realismo del mondo** (priorità dell'utente, prima del resto della v1; ricerca `docs/research/realismo-mondo.md`).
  - Si resta su three/webgpu + Jolt, web e mobile.
  - Scartati:
    - FiveM;
    - Google 3D Tiles (in più bloccate nell'EEA);
    - fotogrammetria e splat (niente rilievi propri).
  - Ticket da 13 a 22:
    - 13, dati e licenze: LiDAR MASE, ortofoto;
    - 14, materiali CC0 KTX2;
    - 15, luce;
    - 16, territorio;
    - 17, edifici;
    - 18, landmark in Blender;
    - 19, vegetazione;
    - 20, costa e lontano;
    - 21, segnaletica;
    - 22, draw call.

- Traffico civile agli incroci (precedenze) e densità per preset: aperto nel [ticket 34](issues/34-traffico-incroci-densita.md).
- Fardella e Mattarella fedeli al video dell'utente (palme sugli spartitraffico, tramonto, edifici e muro della caserma su Mattarella): aperto nel [ticket 35](issues/35-video-fardella-mattarella.md). Ticket 71 (14/12): sullo spartitraffico di Fardella ficus, non palme (foto Commons e OSM, confermato dall'utente); palme solo su Mattarella.
- Garage e modelli delle auto: stile, provenienza, licenze, personalizzazione.
- Ordine e taglio delle altre città (Palermo con la v1.1, poi Catania, Napoli, Roma) e quali circuiti per ognuna.
- Terreno con dislivello: heightfield e strade sul profilo già fatti (`salita.bin`); guida rimisurata in salita e discesa aperta nel [ticket 30](issues/30-salita-guida-rimisurata.md).
- Menu, onboarding, salvataggi e progressione lato UI: menu nel [ticket 25](issues/25-menu.md) con auto, stelle per evento, lingua, audio e tastiera rimappabile; restano gamepad rimappabile, garage completo (ticket 23) e onboarding.

- Richieste dell'utente del 2026-12-09, con i prompt in `prompt-ticket-36-48.md`:
  - [36 tramonto: meno luce, cielo rosso e sole rosso-arancio](issues/36-tramonto-troppa-luce.md);
  - [37 curve strette](issues/37-curve-strette.md);
  - [38 freno a mano](issues/38-freno-a-mano.md);
  - [39 replay](issues/39-replay.md);
  - [40 partenza con countdown](issues/40-partenza-countdown.md);
  - [41 velocità e salute per auto](issues/41-caratteristiche-auto.md);
  - [42 Fuat troppo grande](issues/42-scala-fuat.md);
  - [43 grafica delle auto](issues/43-grafica-auto.md);
  - [44 semafori che si rompono](issues/44-semafori-come-pali.md);
  - [45 auto in sosta dinamiche](issues/45-auto-in-sosta-fisica.md);
  - [46 ciclo del giorno](issues/46-ciclo-del-giorno.md);
  - [47 negozi con nomi inventati e distribuzione](issues/47-negozi-nomi-e-distribuzione.md);
  - [48 elicottero della caserma](issues/48-elicottero-caserma.md);
  - [49 città fedele alla mappa: zone vuote, funivia e strade](issues/49-citta-fedele-mappa.md);
  - audio più realistico: [ticket 29](issues/29-audio.md), risolto.
- Scarpate agli angoli convessi dei marciapiedi in salita (resto del ticket 50, 3 difetti oltre 2 m nell'abitato): aperto nel [ticket 52](issues/52-scarpate-angoli-convessi.md).
- [Fuat in scala](issues/42-scala-fuat.md): i GLB erano modellati sul veicolo fisico (4,4 m); Fuat ×0,77 (3,40 m) in grafica e scatola di collisione, ruote fisiche e massa invariate: guida identica. Masuki ×0,79 (3,66 m); ruote visive dentro i parafanghi (`wheelX`).
- [Freno a mano](issues/38-freno-a-mano.md): girava meno dello sterzo (`drift` 0,85) e da piano non frenava; `drift` 1,5, `driftGrip` 0,075, `hbStop` sotto 36 km/h: inversione a 60 km/h 111° → 165° in 1 s, da 20 km/h si ferma in 4 m. Guida senza freno a mano identica.
- [Grafica delle auto](issues/43-grafica-auto.md): flotta procedurale di 4 sagome (berlina, utilitaria, SUV, furgone) con la stessa topologia, scelte per istanza (morph su InstancedMesh, attributi nello shader su BatchedMesh): +0 draw call, 728 → 564 triangoli, fari accesi di sera, scatole fisiche per sagoma; clearcoat sulle giocabili. Interni e pipeline Blender non fatti.

- Richieste dell'utente del 2026-12-12, con i prompt in `prompt-ticket-53-62.md`:
  - [53 logo e graffiti](issues/53-logo-e-graffiti.md) (sorgenti in `assets/master/logo/`);
  - [54 menu in stile arcade](issues/54-menu-stile-arcade.md);
  - [55 colonna sonora jazz fusion](issues/55-colonna-sonora-jazz-fusion.md);
  - [56 città più realistica](issues/56-citta-piu-realistica.md): benzinai, stadio, campetti, ville, chiese, Cittadella, carcere, spiagge, centro, altimetria, palazzi e colori; Google solo come riferimento a occhio;
  - [57 panorama più nitido](issues/57-panorama-citta.md);
  - [58 costa, spiaggia, acqua](issues/58-costa-spiaggia-acqua.md);
  - [59 NOS](issues/59-nos-suono-ed-effetto.md);
  - [60 suoni ed effetti di gara](issues/60-suoni-ed-effetti-gara.md);
  - [61 fumo realistico](issues/61-fumo-realistico.md);
  - [62 schermo grande e gamepad sul PC](issues/62-schermo-grande-e-gamepad.md).

- Dal ticket di ricerca 56 (città più realistica, ordine confermato; spiagge nel 58):
  - [66 luoghi procedurali da OSM (benzinai, campetti, Villa Margherita e Villa Pepoli)](issues/66-luoghi-osm-benzinai-campetti-ville.md);
  - [67 landmark Blender (Stadio Provinciale, PalaIlio, Carcere, Cittadella, 5 chiese)](issues/67-landmark-stadio-carcere-cittadella-chiese.md);
  - [68 altimetria urbana estesa (LiDAR DTM 2 m + LIFT 4 m)](issues/68-altimetria-urbana-lidar-lift4.md);
  - [69 centro storico più definito](issues/69-centro-storico-definito.md);
  - [70 palazzi veri e colori fedeli](issues/70-palazzi-colori-fedeli.md): Via Fardella fatta col ticket 71 (palette dalle foto).

- Richieste dell'utente del 2026-12-13:
  - [63 ciclo del giorno più duraturo e sfumato](issues/63-ciclo-giorno-lento-sfumato.md);
  - [64 zero traffico nelle strade strette](issues/64-traffico-no-strade-strette.md);
  - [65 macchine avversarie più veloci](issues/65-rivali-piu-veloci.md).

- Richiesta dell'utente del 2026-12-14:
  - [71 città e strade fedeli zona per zona su riferimenti fotografici (metodo Cittadella/stadio)](issues/71-citta-fedele-da-riferimenti.md): zona Via Fardella e viali fatta il 14/12 ([report](../../docs/research/71-fardella.md)); restano le altre zone.

## Out of scope

- Marchi, loghi e modelli di auto reali senza licenza.
- Google 3D Tiles / Google Earth come asset di gioco (termini d'uso).

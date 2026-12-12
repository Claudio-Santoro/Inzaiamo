# Traffico civile: incroci, precedenze e densità

Type: prototype
Status: claimed
Blocked by: 28

## Question

Come si comporta il traffico civile agli incroci e quante auto ci sono per preset grafico, restando deterministico
(passo fisso, generatore fisso) e leggero sul telefono medio.

Oggi (`src/traffic.ts`):
- 14 auto su binario nella corsia di destra dei viali larghi ≥ 9 m, 11–15 m/s, alla fisica solo dopo un urto;
  rinascono vicino al giocatore; nelle prove a tempo non ci sono (ticket 28);
- frenano solo per le altre auto del traffico, non per il giocatore né per i rivali;
- agli incroci scelgono un tratto a caso e passano senza guardare: niente precedenze, stop o semafori;
- la densità è fissa: non dipende dal preset grafico.

Da decidere e provare:
- precedenze agli incroci (destra, stop dai dati OSM se ci sono) e attesa senza ingorghi che si bloccano;
- frenata davanti al giocatore e ai rivali fermi in corsia, sorpasso di un'auto ferma;
- densità per preset (Basso / Medio / Alto) e costo misurato sul telefono;
- traffico in salita sulla SP31 (strade strette, tornanti);
- i rivali del ticket 28 vedono già il traffico (`traffic.moving()`): non deve cambiare.

Attenzione:
- la guida del giocatore non cambia (`TUNE`/`ASSIST`);
- `npm run determinismo` identico tra Chromium, Firefox e WebKit;
- ogni oggetto Jolt temporaneo va distrutto.

Fatto quando: agli incroci del centro il traffico si dà la precedenza senza incastri per 5 minuti di guida libera;
densità diversa per preset con fps misurati sul telefono; determinismo identico; `npm test` verde; scelta scritta qui sotto.

### 2026-12-09: precedenze, frenata, sorpasso, densità

In `src/traffic.ts`:
- **Precedenza a destra** agli incroci veri (nodi con 3 o più strade). Prima della linea di arresto, a metà larghezza
  più 4 m dal centro, si cede a chi è già dentro o ne sta uscendo e a chi arriva di traverso da destra. Dopo 2 s di
  attesa si passa comunque, così non si formano blocchi in cerchio. Semafori e stop OSM non usati: i semafori di
  `signage.ts` sono solo arredo.
- **Frenata** anche davanti al giocatore e ai rivali in corsia (`step(…, rivals)` da `main.ts`).
- **Sorpasso**: dopo 3 s fermo dietro qualcuno fermo, 4 s a 3,2 m sulla sinistra. Non guarda chi arriva nell'altra
  corsia, lo evita solo la frenata.
- **Incastri**: si rinasce dopo 4 s oltre i 60 m dal giocatore, come prima, e ora anche dopo 12 s da vicino
  (minirotonda di Regina Elena / Duca d'Aosta: anello di raggio ~6 m largo 7,3 m).
- **Densità per preset** (`TRAFFIC_COUNT`): Basso 8, Medio 14, Alto 18, Ultra 22, anche quando il preset cambia dal
  menu o in `?misura`. Le auto in più dormono sotto terra (`DeactivateBody`) e Jolt non le simula.
  Il numero entra nella fisica: due telefoni con preset diversi non hanno lo stesso mondo, e per il multiplayer servirà
  un numero unico per partita.

Prova `tmp-vista/t34.html`: 5 minuti simulati col giocatore fermo all'imbocco della minirotonda (il caso peggiore).

| | auto | contatti fra auto | rinate incastrate | ferme | velocità media |
|---|---|---|---|---|---|
| prima | 14 | 3 | 0 | 54% | 21 km/h |
| dopo, Basso | 8 | 0 | 1 | 7% | 41 km/h |
| dopo, Medio | 14 | 0 | 11 | 17% | 37 km/h |
| dopo, Ultra | 22 | 1 | 32 | 21% | 34 km/h |

Prima le auto si ammucchiavano sul giocatore fermo e non rinascevano mai, perché erano a meno di 60 m. Passo della
fisica su PC: 0,5 ms prima, 0,6–0,9 ms dopo con 14 auto.
Determinismo: Chromium, Firefox e WebKit identici al bit, REF `bd3f1ed38bc3340c`.

Restano: fps per preset sul telefono e traffico sulla SP31 (oggi va sui viali `v`, provinciali comprese: da guardare).

### 2026-12-12: traffico in salita (SP31, SP3)

Prova `tmp-vista/t34.html?dove=salita` (giocatore fermo a metà della SP3, `&g=3` all'imbocco da Via Argenteria). Contati
anche gli scarti fra velocità comandata e vera e gli stacchi dalla quota della strada.

Trovato:
- **auto che saltellano e si fermano in salita**: si imponeva solo la velocità orizzontale e la scatola restava in piano;
  sulla rampa lo spigolo picchiava, Jolt la sbalzava (fino a 2,3 m sopra la strada) e le toglieva fino a 15 m/s in un
  passo. Entro 20 m dal giocatore lo scarto passava per un suo urto: l'auto veniva lasciata alla fisica e restava ferma
  in corsia, con la coda dietro (30% di auto ferme all'imbocco della SP3).
- **corsia larga come OSM**: il traffico usava `r.w` (11 m sulla SP3) e non `roadWidth` (6,5 m), quindi la corsia stava
  a 2,75 m dal centro. Non era la causa dei salti, ma la fiancata sporgeva dal bordo.

Fatto in `src/traffic.ts`:
- larghezza da `roadWidth`, la stessa della strada disegnata (SP3 6,5 m, provinciali 9, Mattarella 7);
- muso inclinato con la pendenza della corsia (`level` 2 m avanti e 2 m indietro);
- velocità verticale comandata: pendenza × velocità più una molla verso `level + 0,6 + LIFT`;
- `LIFT` = 15 cm di luce sotto la scatola sul binario, e il disegno scende di altrettanto (ruote sull'asfalto). Le auto
  lasciate alla fisica poggiano sul fondo della scatola come prima;
- la quota si legge all'inizio del passo: `GetPosition()` di Jolt è un temporaneo che le letture sulle altre auto
  riscrivono. Usarla dopo faceva esplodere la molla.

5 minuti simulati, 14 auto:

| | urti falsi | stacchi > 1,5 m | auto ferme | rinate incastrate | velocità media | passo |
|---|---|---|---|---|---|---|
| salita, prima (3 min) | 2 | 90 campioni (max 2,3 m) | 11% | 3 | 40 km/h | 0,43 ms |
| salita, dopo | 0 | 0 (max 1,0 m) | 0% | 1 | 45 km/h | 0,53 ms |
| imbocco SP3, prima (3 min) | 5 | 30 | 30% | 11 | 31 km/h | 0,38 ms |
| imbocco SP3, dopo | 0 | 1 (1,5 m) | 0% | 3 | 45 km/h | 0,55 ms |
| salita, Ultra (22 auto) | 0 | 0 | 1% | 10 | 45 km/h | 0,86 ms |

Nel centro, all'imbocco della minirotonda, i valori restano quelli del 9/12: Basso 1 rinata, 8% ferme; Medio 12 e 20%;
Ultra 24 (prima 32) e 15%.
Il passo cresce di circa 0,1 ms con 14 auto, per tre letture di `level` in più per auto.
Determinismo: Chromium, Firefox e WebKit identici al bit, `REF` `730bee908eeeafb7` (`prova.html`).

`npm test`: 6 su 7. "Carica, disegna, l'auto accelera" va in timeout anche sul codice di prima (`git stash`): con il
rendering software oggi la pagina gira a ~7 fps e il clic sul menu non arriva.

Restano:
- fps per preset sul telefono (`?misura`, guida libera in città e sulla SP31);
- uno scatto da vicino delle auto in salita: le ruote dovrebbero toccare la strada, ma non l'ho visto.

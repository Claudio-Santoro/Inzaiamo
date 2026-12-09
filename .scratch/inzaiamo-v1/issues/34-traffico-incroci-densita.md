# Traffico civile: incroci, precedenze e densità

Type: prototype
Status: open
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

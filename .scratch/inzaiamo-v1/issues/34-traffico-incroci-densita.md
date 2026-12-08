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

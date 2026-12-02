# Inzaiamo

Corse e auto-scontri arcade nelle città italiane vere. Nel browser, installabile come PWA.
Scheletro attuale: guida libera su **Via Fardella, Trapani**.

## Avvio

```bash
npm install
npm run dev        # http://localhost:5173 (anche dal telefono sulla stessa rete: vite --host)
npm test           # smoke test Playwright: carica, disegna, l'auto accelera e sterza
npm run build      # build di produzione in dist/ (con service worker)
npm run deploy     # build + wrangler deploy su Cloudflare (serve `npx wrangler login`)
```

## Comandi

| | Tastiera | Gamepad | Touch |
|---|---|---|---|
| Gas | W / ↑ | RT | GAS |
| Freno / retro | S / ↓ | LT | FRENO |
| Sterzo | A D / ← → | stick sinistro | SINISTRA / DESTRA, oppure giroscopio |
| Freno a mano | Spazio | A | FRENO A MANO |
| Raddrizza | R | Y | — |

## Struttura

```
src/main.ts     renderer (WebGPU, fallback WebGL2), loop con fisica fissa a 60 Hz, camera d'inseguimento
src/car.ts      auto: veicolo Jolt + aiuti arcade in sterzata, aderenza e derapata (manopole in TUNE e ASSIST)
src/physics/    kit jolt-driving (mondo Jolt a passo fisso e veicolo), copiato invariato dalla skill
src/city.ts     dati OSM → strade, edifici e collisioni
src/input.ts    tastiera, gamepad, touch, giroscopio → un unico Input
src/i18n.ts     testi IT/EN
scripts/fetch-osm.mjs   scarica un'area da OpenStreetMap (npm run osm)
public/sw.js    service worker (rete prima, cache come riserva)
.scratch/inzaiamo-v1/   mappa wayfinder: le decisioni ancora aperte
```

## Pipeline delle città

- **Attuale (scheletro):** Overpass API → `scripts/fetch-osm.mjs` (metri locali) → `public/data/*.json` → geometria creata a runtime in `src/city.ts`.
- **Obiettivo:** OSM → Blender (Blosm) → GLB ottimizzato (Meshopt/Draco + KTX2, LOD, chunk). È da decidere nel ticket *Pipeline città OSM → Blender → GLB*.

## Licenze dei dati

Mappe © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licenza ODbL: l'attribuzione è visibile nel gioco.
I file `public/data/*.json` sono estratti di OpenStreetMap e restano sotto [ODbL](https://opendatacommons.org/licenses/odbl/); si rigenerano con `scripts/fetch-osm.mjs`.

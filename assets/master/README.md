# Asset Master (HD) — Inzaiamo

Questa cartella ospita i **sorgenti master ad alta qualità** degli asset del gioco, separati dagli asset ottimizzati per il web in `src/models/`, `src/tex/` e `public/data/`.

## Perché questa separazione (Opzione A — Dual-Tier)

Inzaiamo usa una **sola codebase** (Three.js WebGPU/WebGL2 + Jolt Physics) per due distribuzioni:
1. **Browser / PWA (`VITE_ASSET_TIER=web`, default)**: avvio rapido (≤ 5 s su 4G), texture compresse, geometrie leggere e audio essenziali.
2. **APK HD via Capacitor (`VITE_ASSET_TIER=hd`, Fase 2–3)**: tutti gli asset in locale senza limiti di rete, texture PBR KTX2/ASTC complete (`albedo`, `normal`, `roughness`, `ao`), modelli Blender ad alta definizione e campioni audio ricchi.

## Struttura consigliata

```
assets/
├── fonts/              # Sorgenti font (es. Saira)
└── master/
    ├── models/         # File .blend e GLB non decimati (auto, landmark, arredo)
    ├── textures/       # Texture PBR 2K/4K originali CC0 (ambientCG, ecc.)
    ├── audio/          # Campioni WAV/FLAC originali (motori, gomme, crash)
    └── cities/         # Dati grezzi / script di cottura per città extra
```

## Regole operative (Fase 1)

- **Mai modificare o sovrascrivere un master** quando comprimi un asset per il browser: genera sempre la versione leggera in `src/` o `public/` lasciando intatto il sorgente qui.
- **Licenze**: per ogni asset esterno annota autore e licenza (CC0, CC BY 4.0, ecc.) in un `CREDITS.md` nella relativa sottocartella. Vietati modelli/marchi di auto reali senza licenza e dati Google 3D Tiles.
- **Nomi coerenti**: usa gli stessi identificativi logici tra `web` e `hd` (es. `fuat.glb`, `masuki.glb`, `ligny.glb`) così `assetUrl()` in `src/platform.ts` può risolvere automaticamente la variante HD in Fase 2.

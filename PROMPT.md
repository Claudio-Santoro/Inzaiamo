# Progetto: Inzaiamo — racing/auto-scontro browser + PWA

## Visione
Gioco di corse e auto-scontro stile **Burnout** (takedown, crash spettacolari, boost),
grafica il più vicino possibile all'AAA, camera e feeling alla **GT Rivals / Need for Speed**.
Gira nel **browser** ed è installabile come **PWA** (desktop + mobile).
Mappe = **circuiti cittadini reali**: Trapani (prima), poi Palermo, Catania, Napoli, Roma.

## Decisioni già prese (non rimetterle in discussione senza un motivo forte)
- Motore: **Three.js** (WebGPU con fallback WebGL2) — in alternativa Babylon.js se in plan mode emerge un motivo concreto.
- Fisica veicoli e collisioni: **Rapier** (WASM).
- Build: **Vite** + TypeScript; PWA con vite-plugin-pwa.
- Città: dati **OpenStreetMap** (licenza ODbL, attribuzione obbligatoria) → **Blender** + addon Blosm/BlenderGIS → export **GLB** (Draco/Meshopt + texture KTX2), LOD e streaming a chunk.
- VIETATO usare Google 3D Tiles / Google Earth come asset di gioco (i termini lo vietano).
- Asset: Kenney.nl (CC0) come placeholder, audio dai bundle GDC di **Sonniss**, OpenGameArt solo dopo aver verificato la licenza.
- Scartati: Unity, Unreal, Godot (pessimi su web/PWA e mobile).
- Ambiente: WSL2. Claude in Chrome non funziona da WSL → per i test nel browser usa Playwright o chiedimi di aprire Claude Code da Windows.

## Come voglio che lavori
1. **Parti in plan mode.** Niente codice finché non approvo il piano.
2. **Skill:**
   - Usa `find-skills` per cercare skill utili (three.js, webgpu, game dev, PWA, Rapier, Blender, gestione asset 3D, audio).
   - Controlla quali skill e plugin ho usato nei progetti precedenti (`~/.claude/`, `~/.claude/plugins/installed_plugins.json`, gli altri repo in `~/repo/workspaceVS/`) e proponimi quelli adatti qui.
   - Usa **wayfinder** (se non è installata, trovala con find-skills e chiedimi prima di installarla).
   - Usa **impeccable** per HUD, menu, garage, schermate di selezione città, UI touch su mobile.
   - Per ogni skill o plugin che vuoi installare: dimmi nome, fonte e perché serve, poi aspetta il mio sì.
3. **MCP:** proponi gli MCP che servono davvero (es. **blender-mcp** per modellare e esportare da Claude, Playwright per testare nel browser, Figma per i mockup UI che è già installato). Stesse regole: nome, fonte, motivo, mio ok.
4. **Fammi tutte le domande che ti servono**, ad esempio:
   - target di performance (fps / dispositivi minimi), mobile first o desktop first
   - single player only o multiplayer in futuro
   - controlli (tastiera, gamepad, touch, giroscopio)
   - modalità di gioco della prima versione (time trial, gara contro IA, takedown, free roam)
   - quale tratto di Trapani usare come primo circuito
   - livello di danno visivo delle auto (deformazione mesh vs pezzi che si staccano)
   - hosting (Vercel, Netlify, Cloudflare Pages, GitHub Pages)
   - lingua UI, nome definitivo, licenza del codice

## Primo traguardo (lo scheletro)
- Repo Vite + TS + Three.js + Rapier + PWA che parte con `npm run dev` e si installa come PWA.
- Una scena con **un'auto guidabile** (fisica Rapier, camera di inseguimento stile NFS) su **un tratto di strada di Trapani** ricavato da OSM (anche grezzo).
- Pipeline documentata nel README: OSM → Blender → GLB ottimizzato → gioco.
- Un controllo automatico minimo (smoke test Playwright: la pagina carica, il canvas renderizza, l'auto si muove).
- Struttura cartelle semplice, niente astrazioni anticipate: solo ciò che serve per questo traguardo.

## Output del plan mode
- Domande per me (raggruppate, max 4 alla volta)
- Lista di skill, plugin e MCP proposti, con motivazione
- Struttura del repo
- Passi numerati fino allo scheletro funzionante
- Rischi principali (performance mobile, dimensione asset città, licenze)

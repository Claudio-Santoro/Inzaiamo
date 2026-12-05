# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (PWA mobile-first) → APK Android HD (Capacitor sulla stessa codebase, vedi `docs/apk-hd-plan.md`)

## Stack
Three.js (WebGPURenderer con fallback WebGL2) + Jolt Physics (WASM) + Vite + TypeScript, PWA con manifest e service worker scritti a mano, hosting su Cloudflare (solo asset statici). Jolt scelto nel ticket wayfinder 01 (più leggero e veloce di Rapier, tarato per la stessa guida arcade).

## Users
Appassionati di racing che conoscono Need for Speed, Burnout e GT e cercano sessioni lunghe di guida.
Giocano da PC con gamepad o tastiera e da telefono in orizzontale, e pretendono reattività e leggibilità a 200 km/h.

## Product Purpose
Gioco di corse e auto-scontro arcade alla Burnout (takedown, crash, boost) che gira nel browser e si installa come PWA.
È un successo se la guida è divertente su un telefono medio e se le città sono riconoscibili per chi le conosce.

## Positioning
Si guida in circuiti cittadini **reali** di città italiane (Trapani, poi Palermo, Catania, Napoli, Roma) ricostruiti da OpenStreetMap, senza installare nulla.

## Operating Context
- Mobile-first ma anche desktop; telefono in orizzontale, schermo intero.
- Comandi: tastiera, gamepad, touch, giroscopio.
- Multiplayer online previsto più avanti (fisica a passo fisso già oggi).

## Capabilities and Constraints
- Scheletro attuale: guida libera su Via Fardella (Trapani), auto segnaposto.
- Dati OSM con licenza ODbL: attribuzione "© OpenStreetMap contributors" sempre visibile.
- Vietati Google 3D Tiles / Google Earth come asset; vietati marchi e modelli di auto reali senza licenza.
- Aperto: modalità di gioco della v1, sistema danni, grafica "AAA" su mobile, pipeline città via Blender, versione APK HD via Capacitor dopo la v1 web (vedi la mappa wayfinder e `docs/apk-hd-plan.md`).

## Brand Commitments
- Nome definitivo: **Inzaiamo**.
- Interfaccia bilingue **italiano + inglese** fin da subito.

## Evidence on Hand
- `public/data/fardella.json`: estratto OSM di Via Fardella e dintorni.
- Nessun asset grafico, logo, auto o audio definitivo: non inventarli come se fossero definitivi.

## Product Principles
1. Prima la sensazione di guida, poi tutto il resto: ogni schermata serve a tornare in strada.
2. Città vere e riconoscibili, ma il divertimento arcade vince sul realismo.
3. Gira bene su un telefono medio, oppure non si fa.
4. Leggibile a colpo d'occhio a tutta velocità.

## Accessibility & Inclusion
- Comandi completamente rimappabili (tasti, gamepad, zone touch).
- Sicuro per il daltonismo: nessuna informazione affidata solo al colore (avversari, traguardi, danni, stato).

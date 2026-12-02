# Peso di avvio su mobile

Type: research
Status: resolved

## Question

Il bundle dello scheletro pesa 1,9 MB gzip (WASM di Rapier in base64 + three WebGPU). Come si porta il primo avvio sotto una soglia accettabile su 4G (WASM separato, code splitting, precache del service worker, caricamento progressivo della città)?

## Answer

Ricerca: [docs/research/09-peso-avvio.md](../../../docs/research/09-peso-avvio.md). Tempi stimati da byte e latenze, da misurare sul telefono.
- Soglia (Lighthouse "Slow 4G"): primo frame giocabile ≤ 5 s alla prima visita (limite 8 s con avanzamento visibile), ≤ 800 KB compressi sul percorso critico, ≤ 2 s alle visite successive. Oggi ~1,18 MB e 7,5–9 s.
- Passi in ordine: 1) avvio in parallelo di Jolt, renderer e città; 2) `jolt-physics/wasm` separato (compilazione in streaming + cache del codice compilato; cambia una decisione fissa di CLAUDE.md, la decide l'utente); 3) service worker cache-first su `/assets/*` + `_headers` immutable + chunk separati; 4) schermata di caricamento a tappe + `compileAsync`; 5) misurare la compressione reale di Cloudflare, eventualmente brotli 11 pre-compresso; 6) solo se serve, build ridotta di Jolt.
- Non conviene oggi: tree-shaking di three (~250 KB gzip) e caricamento progressivo della città (30 KB gzip).

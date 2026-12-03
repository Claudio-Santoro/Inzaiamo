# Determinismo di Jolt tra browser diversi

Type: prototype
Status: resolved

## Question

Con gli stessi input scriptati, l'hash di `SaveState` dopo N tick è identico su Chromium, Firefox e WebKit (e su un telefono Android e un iPhone)? Prima con il codice attuale, poi con `Math.tan`/`hypot` sostituiti da operazioni + − × ÷ e `sqrt`. Serve scaricare i browser Playwright Firefox e WebKit (chiedere all'utente). Vedi `docs/research/07-netcode.md`.

## Answer

**Sì, sulla stessa macchina i tre motori sono identici al bit** (2026-12-03, WSL2 x86-64).
- Banco: `npm run determinismo` (`scripts/determinismo.mjs` + `tests/determinismo.page.ts`, serve `npm run dev`). Moduli veri del gioco, città di Via Fardella con collisioni, 1200 passi a 60 Hz con gas, sterzate, freno a mano e frenata; impronta SHA-256 delle pose dell'auto ogni secondo.
- Risultato: Chromium (V8), Firefox 157 (SpiderMonkey) e WebKit 27.2 (JavaScriptCore) → stessa impronta `deed006e367173b4` e stessa posizione finale, per tutti i 20 s. Due esecuzioni Chromium identiche tra loro.
- Quindi oggi **non serve** sostituire `Math.tan`/`hypot` né toccare il kit `jolt-driving`.
- Limite: tutto su una CPU x86 e un solo sistema operativo. JavaScriptCore e altri motori possono usare la libm del sistema per `tan`/`sin`/`cos`: va ripetuto su un telefono Android e un iPhone reali (ARM) prima del netcode, con una pagina che mostri l'impronta.

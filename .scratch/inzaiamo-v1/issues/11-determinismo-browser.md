# Determinismo di Jolt tra browser diversi

Type: prototype
Status: open

## Question

Con gli stessi input scriptati, l'hash di `SaveState` dopo N tick è identico su Chromium, Firefox e WebKit (e su un telefono Android e un iPhone)? Prima con il codice attuale, poi con `Math.tan`/`hypot` sostituiti da operazioni + − × ÷ e `sqrt`. Serve scaricare i browser Playwright Firefox e WebKit (chiedere all'utente). Vedi `docs/research/07-netcode.md`.

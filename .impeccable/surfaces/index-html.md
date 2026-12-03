---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# HUD di gara (index.html)

Scope: l'HUD in gara e i comandi touch del gioco. Modo: Experience (la strada guida, l'HUD si fa da parte).
Audience: appassionati di racing, telefono in orizzontale con i pollici sugli angoli bassi, oppure PC con tastiera o gamepad.
Vincoli dall'utente: non coprire la strada, niente di troppo serio, niente di caotico; ogni città ha il suo colore. Riferimento di qualità: Need for Speed, Burnout, GT.
Oggi esistono solo velocità, fps, aiuto e comandi touch: posizione, giro, boost, salute e takedown si aggiungono con le loro meccaniche, nella grammatica qui sotto (anteprima: `.impeccable/mocks/decision/standard.html`).

## Direction contract

THESIS: lo standard del genere racing arcade fatto con cura, non reinventato; rifiuta l'HUD che riempie gli angoli bassi e il centro dello schermo, dove stanno pollici e strada.
OWN-WORLD: corsivo condensato bianco (Saira, wdth 75) con ombra morbida sulla scena, un solo colore di città come accento (Trapani arancio #ff6a00), barre inclinate di 15°, arco del tachimetro bianco su traccia bianca al 25%; nessun pannello, il testo galleggia sulla scena.
STORY: a colpo d'occhio la velocità; con un secondo sguardo posizione, giro e salute; i comandi touch si sentono sotto i pollici senza nascondere la strada.
FIRST VIEWPORT: arco del tachimetro in basso al centro con km/h grandi dentro; in alto a sinistra fps e aiuto (desktop); comandi touch negli angoli bassi, gas più grande col bordo del colore città; attribuzione OSM in basso a sinistra; giroscopio in alto al centro.
FORM: lo standard del genere (canon), scelto dall'utente ("utilizza lo standard, andiamo sul sicuro"); seed:f435824e67e37e2c
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

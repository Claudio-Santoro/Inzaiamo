# Panorama della città più nitido

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-12: panorama della città migliore, che si veda bene, miglior risoluzione.

Il lontano oggi sta in `src/backdrop.ts` (ticket 20). Da capire prima cosa intende l'utente: lo sfondo oltre la zona di
gioco (Erice, monti, isole Egadi), la città vista da lontano (dal Monte Erice, dall'elicottero del ticket 48) o la
risoluzione di rendering in generale (`src/graphics.ts`). Riprodurre, mostrare scatti e chiedere con AskUserQuestion.

Strade possibili: impostor/texture del lontano a risoluzione più alta, LOD degli edifici a distanza, foschia meno
impastata, pixel ratio per preset. Ogni scelta misurata sul telefono; l'HD può andare solo nel tier `hd`.

Fatto quando:
- scatti prima/dopo dagli stessi punti;
- fps del telefono e peso misurati; `npm test` passa.

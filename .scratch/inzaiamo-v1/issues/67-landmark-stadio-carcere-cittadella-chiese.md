# Landmark Blender: Stadio Provinciale, Carcere, Cittadella della Salute e chiese maggiori

Type: task
Status: open

## Question

Figlio del ticket di ricerca [56](56-citta-piu-realistica.md) (`docs/research/56-citta-piu-realistica.md`), priorità 2.

Oggi lungo l'asse di Casa Santa / Viale della Provincia e nei viali principali di Trapani mancano i grandi edifici riconoscibili:
- **Stadio Polisportivo Provinciale** (`way/277807894`, `(1821, -1049)`) e **PalaIlio** (`way/105432015`, `(48, 539)`) sono spianate vuote o scatole anonime;
- **Casa Circondariale Pietro Cerulli** (`way/243766050`, `(1648, -1874)`) appare come un edificio basso con saracinesche di negozi al piano terra;
- **Cittadella della Salute** (Viale della Provincia 2 / Via Cesarò 125, `x∈[1650,1950], z∈[-1550,-1180]`) e **Ospedale Sant'Antonio Abate** (`way/137082746`, `(2181, -963)`) si confondono con normali palazzine residenziali;
- tra le **64 chiese** su OSM, solo 6 hanno un modello Blender (`San Lorenzo`, `Gesuiti`, `Purgatorio`, `Sant'Agostino`, `Badia Nuova`, `Duomo Erice`); monumenti chiave come il **Santuario dell'Annunziata (Madonna di Trapani)** sono ancora parallelepipedi anonimi.

Da fare:
- Modellare in Blender (`scripts/build-landmarks.py`, master `.blend` in `assets/master/models/`, GLB ottimizzati con colori nei vertici e grana TSL condivisa come nel ticket 18, ciascuno `≤ 2,5k` triangoli):
  1. **Stadio Polisportivo Provinciale** (tribuna coperta, curve/gradinate, terreno di gioco con righe e porte, 4 torri faro con luci di sera) + **PalaIlio**;
  2. **Carcere Pietro Cerulli** (muro di cinta continuo 6–7 m, torrette/garitte d'angolo, corpi detentivi grigio-ocra senza vetrine);
  3. **Cittadella della Salute** (Palazzo Verde, padiglioni storici e muro di cinta su Via Vecchia Martogna) + **Ospedale Sant'Antonio Abate**;
  4. **5 chiese iconiche mancanti**: **Santuario dell'Annunziata**, **Basilica di San Nicolò**, **San Domenico**, **San Pietro**, **Sacro Cuore** (o **Maria SS. Ausiliatrice**).
- Collegare i GLB in `src/landmarks.ts` con `hideRadius` mirato per sostituire le scatole OSM mantenendo le collisioni fisiche, e illuminazione serale (`uplight` / fari stadio).
- Riferimento visivo lecito: foto proprie dell'utente / Wikimedia Commons / confronto a occhio (mai ricalco o estrazione automatica da Google).

Vincoli: pipeline Dual-Tier (`assets/master/models/` + GLB web leggeri); budget totale ≤ 100 draw call; nessuna regressione determinismo/fisica.

Fatto quando:
- scatti giorno e sera su Stadio Provinciale, PalaIlio, Carcere, Cittadella della Salute / Sant'Antonio Abate e le 5 nuove chiese;
- conteggio triangoli per GLB, draw call e fps misurati con `?misura`;
- `npm run build`, `npm run build:hd` e `npm test` passano.

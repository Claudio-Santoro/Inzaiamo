# Rapier vs Jolt alla guida

Type: prototype
Status: resolved

## Question

Con la stessa auto e la stessa strada (Via Fardella), quale motore fisico dà la guida arcade migliore su telefono medio e su desktop? Prototipo Jolt (WheeledVehicleController) accanto a src/car.ts, confronto alla guida, fps, peso del WASM, determinismo. Esito: si resta su Rapier o si migra.

## Comments

### 2026-12-02: prototipo pronto, in attesa della prova di guida (HITL)

Prototipo sul branch `wayfinder/01-rapier-vs-jolt`: `src/prototype-jolt/` (kit della skill `jolt-driving` @ce0611b, invariato).
- Guida: `npm run dev` → `/` = Rapier (auto rossa), `/?fisica=jolt` = Jolt (auto blu). Link per passare dall'uno all'altro nell'HUD.
- Benchmark senza rendering: `node src/prototype-jolt/bench.prototype.mjs` (`NO_CITY=1` toglie gli edifici).
- Test: `QS='?fisica=jolt' npm test` → passa con entrambi i motori (avanza, sterza a destra).

Fatti misurati:
- **Peso WASM** (build compat, gzip): Jolt **0,92 MB**, Rapier **1,66 MB**. (Il confronto iniziale diceva "simile": sbagliato, Jolt pesa meno.)
- **Determinismo sulla stessa macchina**: entrambi sì (due run identici → stessa posizione al bit). Cross-platform non verificato.
- **CPU per passo** (stesso processo, 600 passi, città inclusa): Rapier ~6,2 ms, Jolt ~2,6 ms → Jolt ~2,4× più veloce.
  ATTENZIONE: misurato con la VM WSL rallentata ~250× (loop di riferimento 27,7 s invece di ~0,1 s). Il rapporto è indicativo,
  i valori assoluti no: da ripetere a macchina normale. Senza edifici il rapporto non cambia (il costo non è il trimesh).
- Auto Jolt tarata per somigliare a quella Rapier (1200 kg, RWD, `car-jolt.config.prototype.ts`); in 7 s di gas arriva ~70 km/h contro i 115 di Rapier: la sensazione di accelerazione è ancora diversa e va giudicata alla guida.

Manca (dall'utente, alla guida, su PC e telefono): quale dà la guida arcade migliore (risposta dello sterzo, derapata col freno a mano, stabilità, urti contro gli edifici).

### 2026-12-02: l'utente preferisce come gira Rapier → Jolt tarato per girare uguale

Feedback dopo la prova: "Jolt mi piace, ma preferisco Rapier per la guida, si gira meglio".
Misura (`node src/prototype-jolt/turn.prototype.mjs`, sterzo pieno a destra, pista libera):
- Prima: Jolt sottosterzava forte, a 60 km/h 24 °/s (raggio 39 m) contro i 142 °/s di Rapier (raggio 6,5 m). Rapier tiene circa 4,5 g laterali (arcade), le gomme di Jolt no.
- Nota sul kit: la riduzione dello sterzo con la velocità (`taper`) agisce solo sulla grafica delle ruote; la fisica riceve sempre lo sterzo pieno.
- Correzione (`driveJolt` in `car-jolt.config.prototype.ts`, kit invariato): aiuto in sterzata (rotazione verso la legge di sterzo di Rapier, tetto 48 m/s²) + aiuto in aderenza (ruota la velocità verso il muso conservandone il modulo; spento col freno a mano).
- Dopo: 30/60/90 km/h → Jolt 91/150/104 °/s contro Rapier 84/142/110 (entro il 10%); velocità in curva e derapata allineate.
- Resta diversa l'accelerazione (Jolt ~70 contro ~115 km/h dopo 7 s): da giudicare alla guida.

### 2026-12-02: stessa spinta di Rapier + derapata "come Rapier ma meno eccessiva"

Feedback: "voglio la stessa spinta di rapier, inoltre la derapata non mi convince ancora, preferisco quella di rapier, però un po' meno eccessiva".
Misure (`TEST=accel|drift node src/prototype-jolt/turn.prototype.mjs`):
- Spinta: Rapier 0-50/0-100/0-150 = 1,8/3,6/5,6 s. Jolt RWD era bloccato dalla trazione (la coppia non cambiava nulla). Con **4WD + 2000 Nm**: 1,8/3,6/5,6 s, identico.
- Derapata col freno a mano (0,8 s sterzo pieno + freno a mano): Rapier fa un **testacoda** (180° a 60 e 90 km/h, finisce all'indietro); il Jolt di serie invece **frena** (esce a 4-8 km/h).
- Obiettivo scelto: posteriore che parte e velocità conservata come Rapier, niente testacoda.
- Correzione: freno a mano del kit più morbido (1500 Nm, decelerazione 1 m/s²), più in `driveJolt` aderenza residua in derapata (0,03), velocità persa al massimo di 3 m/s², rotazione 0,85×.
- Risultato Jolt: 60 km/h → 47° di traverso, 88° di rotazione, esce a 39 km/h, riallineata in 0,15 s; 90 km/h → 39°, 74°, 67 km/h, 0,18 s.
- Sterzata ricontrollata dopo il 4WD (steerLow 0,5): 86/143/104 °/s contro Rapier 84/142/110.

## Answer

**Jolt**, portato nel gioco in `src/car.ts` (kit `jolt-driving` invariato in `src/physics/`, aiuti arcade in `ASSIST`). Rapier rimosso.
- Perché: WASM più leggero (0,92 contro 1,66 MB gzip), ~2,4× meno CPU per passo (misurato a macchina lenta: il rapporto va riconfermato), kit con strato arcade già pronto.
- La guida che l'utente preferiva (Rapier) è riprodotta su misure: sterzata entro il 5%, spinta identica (4WD, 0-100 in 3,6 s), derapata col freno a mano come Rapier ma senza testacoda. Verdetto dell'utente: "ok chiudi il ticket e porta jolt in car.ts".
- Aperto per il ticket Netcode: il determinismo di Jolt tra dispositivi diversi non è verificato (sulla stessa macchina sì).
- Prototipo e banchi di misura (`turn.prototype.mjs`, `bench.prototype.mjs`) sul branch `wayfinder/01-rapier-vs-jolt` (fuori da main).

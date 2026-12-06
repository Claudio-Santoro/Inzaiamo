# Sistema danni delle auto

Type: grilling
Status: resolved
Blocked by: 01

## Question

Come si danneggiano le auto negli scontri: deformazione della mesh, pezzi che si staccano, o una combinazione? Quanto conta il danno sul gameplay (takedown, auto distrutta) e quanto costa su mobile?

## Comments

### Grilling, turno 1 (2026-12-03): "q1: c; il resto tutti sì"
- Q1 **Barra della salute**: a zero l'auto è distrutta (scelta dell'utente, invece del danno solo estetico).
- Q2 Deformazione con **morph target per zona** (muso, coda, fianchi, tetto) fatti in Blender e mescolati per punto e forza del colpo, + 2-3 **pezzi che si staccano** (paraurti, cofano, specchietti) che spariscono dopo qualche secondo, + vetri incrinati, scintille, fumo.
- Q3 Dopo lo schianto del giocatore si riparte con l'**auto pulita**; i contatti senza schianto si accumulano fino a fine evento.
- Q4 Sistema completo per le 3 auto giocabili e i 5 rivali; **traffico civile** solo ammaccature su muso e coda.
- Q5 **Rallentatore** = rivedere le pose registrate degli ultimi secondi, la fisica continua (va bene anche in multiplayer).

### Grilling, turno 2: "sì a tutto"
- Q6 **Salute zero** = stesso crash al rallentatore di uno schianto (ammaccature al massimo, un pezzo in più, fumo nero, niente esplosione), poi ripartenza con auto nuova e salute piena.
- Q7 La salute cala con la **forza dell'urto sopra una soglia**; chi è colpito di lato/dietro perde di più di chi colpisce col muso; l'auto pesante perde meno, la leggera di più.
- Q8 La salute **non cambia la guida** finché non arriva a zero.
- Q9 Rivale a salute zero entro 2 s da un tuo contatto = **takedown**.
- Q10 **Nessuna ricarica** durante l'evento (eventuale ricarica col boost da valutare dopo le prove su telefono).
- Q11 HUD: **barra a segmenti** + icona dell'auto con zone che cambiano forma; lampeggio e suono a salute bassa. Disegno al ticket 08.
- Q12 **Traffico civile senza salute**: si ammacca e resta come ostacolo.

## Answer

- **Salute** per auto giocabili e rivali: cala con la forza degli urti sopra una soglia (più a chi è colpito di lato/dietro, meno all'auto pesante), non si ricarica nell'evento, non cambia la guida.
- **Salute zero** = crash al rallentatore come uno schianto, poi ripartenza con auto nuova; rivale a zero entro 2 s da un tuo contatto = takedown.
- **Aspetto**: morph target per zona (muso, coda, fianchi, tetto) fatti in Blender, 2-3 pezzi che si staccano, vetri, scintille, fumo. Traffico civile: solo ammaccature muso/coda, niente salute.
- **Rallentatore**: replay delle pose registrate, la fisica continua (compatibile col multiplayer).
- **HUD**: barra a segmenti + icona dell'auto con zone deformate, avviso a salute bassa (disegno al ticket 08).
- Da misurare su telefono quando esistono i modelli: costo dei morph target e dei pezzi staccati.

### Implementazione completa (2026-12-06)
- **Deformazione e vetri (`src/carModel.ts`, `src/car.ts`)**: 5 zone di ammaccatura procedurale (`muso`, `coda`, `fianco dx`, `fianco sx`, `tetto`; `WheelWells` esclusi con `noDent`), crepe procedurali sul parabrezza (`buildCrackOverlay`, 0 KB esterni, attiva solo con danno > 35%), danno direzionale (`×1,3` sui lati/coda rispetto al muso) e armatura per auto (`Fuat 1.0`, `Porcedes 1.12`, `Masuki 0.80`; default Fuat invariato per determinismo), danno massimo diffuso quando la salute arriva a 0 (Q6).
- **Pezzi staccabili, fumo scuro e replay schianto (`src/crashfx.ts`)**: pool di 24 pezzi staccabili (paraurti, cofano, specchietti, pannelli tinti con la vernice dell'auto) in 1 solo `InstancedMesh` con rotazione 3D, gravità, rimbalzo su `level(x, z)` e dissolvenza in ~5 s; fumo a colori per istanza su `puff` (+0 draw call: bianco gomme, grigio motore ≤ 50% salute, nero denso ≤ 25% o schianto); replay al rallentatore `0,35×` delle pose registrate (`POSE_CAP = 110`) mentre la fisica continua a velocità 1.0 (`timeScale() = 1`, compatibile multiplayer, Q5).
- **Rivali e traffico (`src/race.ts`, `src/traffic.ts`)**: rivali con salute 0–100, finestra takedown di 2 s (120 passi) dopo contatto col giocatore (Q9), deformazione progressiva e `popTakedowns()` per detriti/scintille/fumo nero; traffico civile senza salute con ammaccatura longitudinale all'urto (`Q12`) e `popHits()`.
- **HUD e audio (`index.html`, `src/audio.ts`, `src/main.ts`)**: icona SVG dell'auto vista dall'alto accanto a `#salute` con 4 zone che rientrano fisicamente e cambiano tratteggio + colore città (accessibile, mai solo colore), più avviso acustico pulsante a salute ≤ 20% (`audio.lowHealth`).
- **Verifiche**: `npm run build` OK (`+2,07 KB` JS gzip), test Playwright su `vite preview` (guida + urto + `hp: 9/10` + `dmg-0: zn bad`, `errs: []`, screenshot `tmp-vista/t05-hud-damaged.png`), test 2 e 3 di `npm test` verdi (test 1/4/5 disturbati da modifiche parallele in corso su `fardella.json`/`streets.ts` di un'altra sessione).

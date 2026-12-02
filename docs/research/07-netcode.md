# Netcode multiplayer su Cloudflare (ticket wayfinder 07)

Domanda: come si fa un multiplayer di corse con Durable Objects (server autoritativo, rollback/riconciliazione,
latenze mobili) e quanto conta il determinismo del motore fisico scelto (Jolt, `jolt-physics` 1.1.2, `wasm-compat`)?

Data della ricerca: 2026-12-02. Ogni affermazione ha la sua fonte tra parentesi quadre (elenco in fondo).
Le cose **verificate a mano** su `node_modules/jolt-physics` di questo repo sono marcate "(verificato qui)".

## In breve

- **Jolt npm NON è compilato con `CROSS_PLATFORM_DETERMINISTIC`.** L'opzione esiste ma vale `OFF` di default [J1],
  `build.sh` non la passa [J2] e la CI che pubblica su npm lancia `npm run build` → `sh build.sh` senza argomenti [J3][J4].
- **Però non serve, per come lo usiamo noi**: Jolt garantisce il determinismo "se si usa lo stesso codice binario" [JD1],
  e nel browser tutti (telefoni, PC, e un eventuale server) eseguono **lo stesso file `.wasm`**, la cui aritmetica
  float è IEEE 754 con arrotondamento fisso [W1]. L'opzione serve a rendere uguali build *native* diverse (compilatori,
  FMA, istruzioni approssimate SSE/NEON) [JD1][J6]: con un solo binario WASM quei problemi non ci sono.
  È determinismo "per costruzione", **non testato da Jolt su browser diversi**: va verificato da noi (sezione 5).
- **Il punto debole è il nostro JavaScript**: `Math.tan`, `Math.hypot`, `Math.sin/cos/atan2` sono
  "implementation-approximated" nella spec ECMAScript [E1][E2] e possono differire tra V8, SpiderMonkey e JavaScriptCore.
  `src/car.ts` (funzione `assist`) e il kit (`jolt-vehicle.js`) li usano dentro il passo di fisica.
- **Netcode consigliato**: server autoritativo in un Durable Object che fa girare Jolt, client con predizione + riconciliazione
  (ri-simulazione da snapshot con `SaveState/RestoreState` di Jolt [JD2]); takedown decisi solo dal server.
  Né lockstep né GGPO puro: aspettano il giocatore più lento o richiedono determinismo totale peer-to-peer [G1][P1].
- **Ostacolo concreto per Jolt dentro un DO**: il `.wasm` npm dichiara 128 MB di memoria fissa (verificato qui), e un isolate
  Workers ha 128 MB **in tutto**, heap JS + WASM compresi [C5]. Serve una build propria con meno memoria (sezione 3).

## 1. Determinismo di Jolt

### 1.1 Cosa dice Jolt
- Condizioni del determinismo: stesse chiamate API nello stesso ordine, e "The same binary code is used to run the
  simulation" [JD1].
- `CROSS_PLATFORM_DETERMINISTIC` (≈8% più lento) estende la garanzia a compilatori, configurazioni, OS e architetture
  diverse; nella matrice di test c'è anche "WASM32 emscripten running in nodejs" [JD1].
- Avvertenze anche col flag: le query di broadphase non sono deterministiche, l'ordine dei risultati della narrowphase e
  dei callback dei listener può cambiare (multithread), `GetActiveBodies` non ha ordine deterministico [JD1].
- Consigli per il codice applicativo: niente FMA (`-ffp-contract=off`), arrotondamento al più vicino, e **non usare le
  funzioni trigonometriche standard** ma quelle di Jolt, perché "they have different implementations on different
  platforms" [JD1].

### 1.2 Cosa fa davvero la build npm (letto nel sorgente)
- `CMakeLists.txt` di JoltPhysics.js 1.1.2: `option(CROSS_PLATFORM_DETERMINISTIC "Cross platform deterministic" OFF)`;
  se attivo aggiunge solo `-DJPH_CROSS_PLATFORM_DETERMINISTIC` alla glue [J1].
- `build.sh` lancia `cmake ... -DCMAKE_BUILD_TYPE=$BUILD_TYPE "${@}"`: il flag arriva solo se lo passa chi builda [J2].
- La pubblicazione su npm: workflow `build-and-deploy.yml` → `ci/build-examples.sh` → `npm run build` (= `sh build.sh`)
  → `ci/npm-publish.sh` → `npm publish` [J3][J4][J5]. Nessun `-DCROSS_PLATFORM_DETERMINISTIC=ON`.
- Nella build di Jolt, con Emscripten il contraction FMA è comunque spento: `if (CROSS_PLATFORM_DETERMINISTIC OR NOT
  USE_FMADD OR EMSCRIPTEN) add_compile_options(-ffp-contract=off)` [J6].
- Cosa cambia il define nel sorgente Jolt (commit usato da 1.1.2): niente intrinseche approssimate di `rsqrt` su SSE/NEON/RVV
  (e su WASM sono già escluse: `!defined(JPH_PLATFORM_WASM)`) [J7]; niente FMA esplicite [J8]; la negazione diventa
  `0.0f - x` invece di `-x` (cambia solo il segno dello zero tra percorsi di codice diversi) [J9]. Tutte differenze tra
  piattaforme native: dentro un singolo binario WASM non hanno effetto.
- La variante `wasm-compat` che usiamo incorpora **esattamente** lo stesso `.wasm` di `jolt-physics/wasm`
  (stesso SHA-256, 2.027.832 byte) (verificato qui). Client `wasm-compat` e server `wasm` eseguono quindi lo stesso binario.
- La build single-thread non ha SIMD (`ENABLE_SIMD` `OFF`, attivo solo nella build multithread) [J1][J2]: niente
  istruzioni "relaxed" (le uniche, con i NaN, non deterministiche in WASM [W2]).

### 1.3 WebAssembly è deterministico (quasi)
- "Floating-point arithmetic follows the IEEE 754 standard"; "All operators use round-to-nearest ties-to-even";
  "Non-default directed rounding attributes are not supported" [W1].
- Fonti residue di non determinismo: segno e payload dei NaN, istruzioni vettoriali "relaxed", e `memory.grow` /
  `table.grow` (esaurimento risorse) [W1][W2]. Se nella simulazione compare un NaN è già un bug (e il kit si difende
  già dai raggi NaN, `jolt-world.js`).
- Conclusione: due motori WASM conformi che eseguono lo stesso `.wasm` con gli stessi input danno lo stesso risultato
  al bit. È coerente col test fatto in locale (due run → stessa posizione al bit), ma quello era lo stesso browser.

### 1.4 Il nostro JavaScript non lo è
- ECMAScript: il comportamento di `acos ... atan2, cos, ... hypot, ... pow, sin, ... tan` "is not precisely specified",
  "some latitude is allowed in the choice of approximation algorithms" [E1]; `Math.tan` restituisce "an
  implementation-approximated Number value" [E2].
- Invece `Math.sqrt` è esatto (`𝔽(the square root of ℝ(n))`) [E3], e `+ - * /` sui Number sono IEEE double: deterministici.
- Uso nel passo di fisica oggi:
  - `src/car.ts` `assist`: `Math.tan(delta)` (sterzata) e tre `Math.hypot` (muso, velocità) → finiscono in
    `SetAngularVelocity` / `SetLinearVelocity` a ogni passo.
  - `src/physics/jolt-vehicle.js` `update`: `Math.hypot(lvx, lvz)` decide il taper dello sterzo; `flip()`/`reset` usano
    `Math.atan2` e `yawQuat` (`Math.sin/cos`).
  - Il resto (`Math.abs/min/max/sign/round/floor`, `THREE` `applyQuaternion`, `smoothstep`) è aritmetica esatta: ok.
- Una differenza di 1 ulp su `tan` in un browser diverge in pochi secondi in una simulazione caotica (contatti tra auto).

## 2. Modelli di netcode per un racing arcade con contatti

| Modello | Cosa viaggia | Determinismo | Con 100-300 ms e jitter mobile | Per un Burnout-like |
|---|---|---|---|---|
| Lockstep deterministico | solo input [G1] | totale, al bit [G1] | la simulazione aspetta l'input più lento, il buffer aggiunge latenza [G1] | no: un telefono in 4G blocca tutti |
| Rollback GGPO | input, predizione degli input remoti [P1] | totale ("must be fully deterministic") [P2] | nascosta, ma rollback di 6-18 passi ri-simulati per frame | rischioso: pensato per P2P 1v1 [P1]; ri-simulare il mondo Jolt 18 volte per frame su un telefono medio è da misurare |
| Snapshot + interpolazione | stato dal server, il client non simula [G2] | non serve [G2] | ritardo di buffer ≈ 3× l'intervallo di invio (≈100-150 ms a 30 Hz) [G2] | ok per le auto **altrui**, ma la propria auto risponderebbe in ritardo |
| Predizione client + riconciliazione | input con numero di sequenza; il client riapplica gli input non confermati [GB1] | non obbligatorio: lo stato del server corregge [G3] | la propria auto risponde subito; errori corretti in modo morbido | **sì**, ed è la base |

Il nodo dei takedown: un takedown è un contatto tra la mia auto (predetta, nel "presente") e un'auto altrui (che vedo nel
passato, interpolata, o estrapolata). Nessun modello lo rende identico su tutti gli schermi; si sceglie chi ha ragione:
- **il server decide** contatti, crash e takedown (autoritativo, anti-cheat gratis); i client mostrano il crash quando arriva
  lo snapshot, con piccola anticipazione locale solo cosmetica (scintille, suono);
- **predire tutto il mondo** (anche le auto altrui, estrapolando col loro ultimo input) e, a ogni snapshot, `RestoreState`
  + ri-simulazione fino al presente: i contatti locali somigliano molto a quelli del server, le correzioni sono piccole.
  Jolt lo supporta: `PhysicsSystem::SaveState/RestoreState`, BodyID identici (`CreateBodyWithID`), stesso ordine delle API [JD2];
  le API sono esposte in JoltPhysics.js (`SaveState`, `RestoreState`, `StateRecorderImpl`, `CreateBodyWithID`) (verificato qui,
  `dist/types.d.ts`).
- Qui il determinismo **non serve per la correttezza** (vince sempre il server) ma **riduce le correzioni**: con un
  binario WASM unico e JS deterministico, client e server divergono solo per input mancanti, non per arrotondamenti.
- Rocket League (auto fisiche che si toccano) è il caso più vicino: la talk GDC 2018 tratta il suo "networked physics" [R1];
  i dettagli sono solo nel video, non verificati qui.

## 3. Cloudflare Durable Objects come server di gioco

- **Modello**: un DO è un'istanza unica con nome globale, single-thread, adatta a "coordinate between multiple clients ... a
  multiplayer game" con WebSocket [C1]. Una stanza di gara = un DO.
- **Posizione e latenza**: nasce vicino alla prima `get()`; `locationHint` (es. `weur`) vale solo alla prima chiamata, è
  "best effort"; i DO "do not currently change locations after they are created" [C2]. Per giocatori italiani: hint `weur`
  o creazione dal primo giocatore. Su mobile la RTT (100-300 ms) è dominata dalla rete radio, non dal DO.
- **CPU**: 30 s di CPU attiva per richiesta (configurabile fino a 5 min sui DO SQLite); "Each incoming HTTP request or
  WebSocket message resets the remaining available CPU time"; oltre 30 s di calcolo tra un messaggio e l'altro aumenta il
  rischio di eviction [C3]. Con i giocatori che mandano input di continuo il budget si rinnova; il limite reale è il tempo
  del tick (16,7 ms a 60 Hz) su un solo thread.
- **Niente thread** nei Workers ("Threading is not possible"), SIMD sì [C6]: si usa la build single-thread di Jolt.
- **Memoria**: 128 MB per isolate, "including the JavaScript heap and WebAssembly allocations" [C5]. Il `.wasm` di
  jolt-physics 1.1.2 ha una memoria fissa di 2048 pagine = 128 MB, min = max (verificato qui; viene da `INITIAL_MEMORY`
  134217728 e `ALLOW_MEMORY_GROWTH` OFF in [J1]). Quasi certamente non entra: serve una **build propria**, es.
  `./build.sh Distribution -DINITIAL_MEMORY=33554432 -DCROSS_PLATFORM_DETERMINISTIC=ON` (le opzioni passano a cmake [J2]),
  usata **sia dal client sia dal server** per avere lo stesso binario [JD1]. Da confermare con un prototipo.
- **Caricamento WASM**: i Workers importano il `.wasm` come modulo (`import mod from "./x.wasm"`) e
  "WebAssembly.instantiate() only supports pre-compiled modules" [C6][C7]: la variante `wasm-compat` (binario incorporato,
  istanziato da byte) non va bene sul server; serve la variante `wasm` con il modulo passato a Emscripten. Da prototipare.
- **Tick**: gli alarm sono uno solo per oggetto e persistiti [C8], non adatti a 60 Hz; si usa `setInterval` nel DO, che però
  impedisce l'hibernation [C4]. Va bene: durante la gara il DO è attivo comunque; in lobby si sta in hibernation.
- **WebSocket Hibernation**: i client restano connessi mentre il DO è sfrattato dalla memoria, ma lo stato in memoria si
  azzera; si usa con l'API di hibernation, non con `addEventListener` standard (che impedisce l'hibernation) [C4].
  Messaggi ricevuti fino a 32 MiB, soft limit 1.000 richieste/s per oggetto [C3]; meglio raggruppare messaggi piccoli [C4].
- **Costi** (piano Paid): richieste 1 M/mese incluse poi $0,15/M; durata 400.000 GB-s inclusi poi $12,50/M GB-s, sempre
  conteggiata su 128 MB; messaggi WebSocket in ingresso contati 20:1, in uscita gratis [C9]. Piano Free: 100.000 richieste
  e 13.000 GB-s al giorno, solo DO SQLite [C9].
  Conto per una stanza da 8 giocatori, 1 ora, input a 30 Hz (mio calcolo dai prezzi [C9]):
  durata 0,125 GB × 3600 s = 450 GB-s (≈ $0,0056 oltre la franchigia, che copre ≈ 890 ore-stanza/mese);
  messaggi 8 × 30 × 3600 = 864.000 → 43.200 richieste fatturabili ≈ $0,0065. Totale ≈ 1 centesimo/ora-stanza.
  Sul piano Free 13.000 GB-s/giorno ≈ 29 ore-stanza al giorno.
- **Costo CPU di Jolt nel DO**: non trovato in fonti primarie; va misurato (passi/secondo con 8 auto + mesh statica della
  città). È il dato che decide quante stanze per isolate e se il server gira a 60 o 30 Hz.

## 4. Raccomandazione per Inzaiamo

Architettura (quando arriva il multiplayer):
1. Worker (asset + upgrade WebSocket, validazione) → un DO per stanza, creato con `locationHint: "weur"`.
2. Il DO esegue la **stessa** simulazione del client (Jolt WASM single-thread + `car.ts`) a passo fisso 60 Hz.
3. Client → server: input quantizzati con numero di tick, ripetendo gli ultimi 3-4 (la perdita di pacchetti non costa un
   round trip); batch a 30 Hz.
4. Server → client: snapshot a 20-30 Hz (stato Jolt delle auto + stato JS delle auto), con l'ultimo tick di input
   confermato per giocatore.
5. Client: predizione della propria auto e estrapolazione delle altre; a ogni snapshot `RestoreState` + ri-simulazione fino
   al tick corrente; l'errore visivo si assorbe in pochi frame (il rendering è già interpolato).
6. Contatti, crash, takedown, punteggi: solo il server li decide.
Prima versione più semplice possibile: snapshot + interpolazione per le auto altrui, predizione solo della propria; il resto
quando i test su rete mobile vera mostrano correzioni fastidiose.

Cosa fare **già ora** nel single-player (costa poco, non chiude porte):
- Input **quantizzati** prima di entrare nel passo (es. sterzo/gas a interi su 127): la simulazione locale deve usare
  esattamente il valore che andrebbe in rete (oggi giroscopio e touch danno float arbitrari, `src/input.ts`).
- Nel percorso di fisica: `Math.hypot(a, b)` → `Math.sqrt(a*a + b*b)` (esatto per spec [E3]); `Math.tan(delta)` → una
  funzione propria fatta solo di `+ - * /` (|δ| ≤ 0,5 rad, basta un'approssimazione razionale/polinomiale); `atan2/sin/cos`
  di `flip`/`reset` → quaternioni costruiti da Jolt (`Quat.sRotation`, trigonometria di Jolt dentro il WASM [JD1]).
  Il kit `jolt-driving` è "copiato invariato": la modifica a `jolt-vehicle.js` va decisa (fork del kit o patch).
- Tutto lo stato JS della simulazione (`driftSpeed`, `_steer` smussato, `_spin`, …) serializzabile accanto a `SaveState`.
- Corpi creati sempre nello stesso ordine; niente `Math.random`/`performance.now` dentro il passo (oggi già così).
- **Test di determinismo cross-browser** (il vero dato mancante): passo fisso con input scriptati per N tick, hash dello
  stato (`SaveState` → `StateRecorderImpl`) confrontato tra Chromium, Firefox e WebKit con Playwright (già nel progetto),
  idealmente anche su un telefono Android e un iPhone. Se gli hash coincidono con il JS reso deterministico, il rollback
  completo diventa un'opzione reale.

## 5. Cose aperte (da verificare con prototipi)
- Determinismo Jolt WASM tra motori JS diversi: atteso per spec [W1], mai provato su browser diversi da nessuna fonte trovata.
- Jolt con `INITIAL_MEMORY` ridotto dentro un DO: memoria reale, tempo di avvio (limite 1 s per lo scope globale [C5]),
  costo CPU per passo.
- Se `Math.tan` / `Math.hypot` divergono davvero tra V8, SpiderMonkey e JSC sugli input che usiamo (la spec lo permette,
  non lo impone).

## Fonti

JoltPhysics.js (tag 1.1.2) e JoltPhysics (commit `1a14e5e` usato da 1.1.2):
- [J1] https://github.com/jrouwe/JoltPhysics.js/blob/1.1.2/CMakeLists.txt (righe 19-46, 217-218)
- [J2] https://github.com/jrouwe/JoltPhysics.js/blob/1.1.2/build.sh
- [J3] https://github.com/jrouwe/JoltPhysics.js/blob/main/.github/workflows/build-and-deploy.yml
- [J4] https://github.com/jrouwe/JoltPhysics.js/blob/1.1.2/ci/build-examples.sh e `package.json` (`"build": "sh build.sh"`)
- [J5] https://github.com/jrouwe/JoltPhysics.js/blob/1.1.2/ci/npm-publish.sh
- [J6] https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Build/CMakeLists.txt (righe 259-262)
- [J7] https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Jolt/Math/Math.h (righe 118-149)
- [J8] https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Jolt/Core/Core.h (righe 150, 192)
- [J9] https://github.com/jrouwe/JoltPhysics/blob/1a14e5e68d25c425a70fd1f04dcad21339176615/Jolt/Math/Vec3.inl (righe 670-700)
- [JD1] https://jrouwe.github.io/JoltPhysics/#deterministic-simulation (sorgente: `Docs/Architecture.md`)
- [JD2] https://jrouwe.github.io/JoltPhysics/#rolling-back-a-simulation

Specifiche:
- [W1] WebAssembly Core 3.0, Numerics: https://webassembly.github.io/spec/core/exec/numerics.html#floating-point-operations
  e #nan-propagation
- [W2] WebAssembly Core 3.0, Profiles (deterministic profile): https://webassembly.github.io/spec/core/appendix/profiles.html
- [E1] ECMAScript, Function Properties of the Math Object: https://tc39.es/ecma262/#sec-function-properties-of-the-math-object
- [E2] ECMAScript, Math.tan: https://tc39.es/ecma262/#sec-math.tan (e Math.hypot: https://tc39.es/ecma262/#sec-math.hypot)
- [E3] ECMAScript, Math.sqrt: https://tc39.es/ecma262/#sec-math.sqrt

Netcode:
- [G1] Glenn Fiedler, Deterministic Lockstep: https://gafferongames.com/post/deterministic_lockstep/
- [G2] Glenn Fiedler, Snapshot Interpolation: https://gafferongames.com/post/snapshot_interpolation/
- [G3] Glenn Fiedler, State Synchronization: https://gafferongames.com/post/state_synchronization/
- [P1] GGPO README: https://github.com/pond3r/ggpo/blob/master/doc/README.md
- [P2] GGPO Developer Guide: https://github.com/pond3r/ggpo/blob/master/doc/DeveloperGuide.md
- [GB1] Gabriel Gambetta, Client-Side Prediction and Server Reconciliation:
  https://www.gabrielgambetta.com/client-side-prediction-server-reconciliation.html
- [R1] GDC 2018, Jared Cone, "It IS Rocket Science! The Physics of Rocket League Detailed": https://www.gdcvault.com/play/1024972/

Cloudflare:
- [C1] What are Durable Objects: https://developers.cloudflare.com/durable-objects/concepts/what-are-durable-objects/
- [C2] Data location: https://developers.cloudflare.com/durable-objects/reference/data-location/
- [C3] Durable Objects limits: https://developers.cloudflare.com/durable-objects/platform/limits/
- [C4] WebSockets best practices / Hibernation: https://developers.cloudflare.com/durable-objects/best-practices/websockets/
- [C5] Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- [C6] Workers WebAssembly: https://developers.cloudflare.com/workers/runtime-apis/webassembly/
- [C7] Wasm in JavaScript: https://developers.cloudflare.com/workers/runtime-apis/webassembly/javascript/
- [C8] Alarms: https://developers.cloudflare.com/durable-objects/api/alarms/
- [C9] Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/

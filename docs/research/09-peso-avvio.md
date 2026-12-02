# 09 · Peso di avvio su mobile

Ricerca per il ticket wayfinder `.scratch/inzaiamo-v1/issues/09-peso-avvio.md` (dicembre 2026).
Domanda: come si porta il primo avvio sotto una soglia accettabile su 4G?
Ogni affermazione esterna rimanda a [Fonti](#fonti) con [n]. I byte sono misurati in locale sui file già presenti
(`gzip -9`, `brotli -q 11`, `zstd`); i tempi sono **stime** (byte ÷ banda + latenze), da verificare sul telefono.

## 1. Soglia proposta

Profilo di riferimento: il "Slow 4G" di Lighthouse mobile, cioè 150 ms di RTT, 1,6 Mbit/s in download
(≈ 200 KB/s) e CPU rallentata 4× [1]. Lighthouse lo usa per emulare circa l'85° percentile delle connessioni mobili:
copre il 25% più lento del 4G [1]. È quindi prudente per un "telefono medio su 4G", e proprio per questo va bene.

| Momento | Soglia | Motivo |
|---|---|---|
| Schermata di caricamento visibile (LCP) | ≤ 2,5 s al 75° percentile | Soglia "buona" di LCP [2] |
| Primo frame giocabile, prima visita | **obiettivo ≤ 5 s, limite ≤ 8 s** con avanzamento visibile | 5 s è il TTI suggerito da web.dev [3]; 8 s è una scelta nostra per un gioco con fisica WASM |
| Byte compressi sul percorso critico | **≤ 800 KB** | (5 s − ~1 s di connessione e CPU) × 200 KB/s |
| Primo frame giocabile, visite successive | ≤ 2 s, 0 byte dalla rete | La cache del service worker elimina la rete; resta solo la CPU |

Il budget generico di web.dev, 170 KB di risorse critiche [3], è irraggiungibile con Jolt più three:
solo il WASM di Jolt pesa 512 KB anche con brotli 11. La soglia sensata è il tempo, non quei 170 KB.

## 2. Situazione attuale (misurata)

| File | Grezzo | gzip -9 | brotli 11 | zstd -3 |
|---|---:|---:|---:|---:|
| `dist/assets/index-*.js` (unico chunk) | 4 455 KB | 1 176 KB | 848 KB | 1 163 KB |
| di cui `jolt-physics.wasm-compat.js` | 3 236 KB | 912 KB | 630 KB | — |
| di cui three/webgpu + codice nostro (per differenza) | ~1 219 KB | ~264 KB | ~218 KB | — |
| `jolt-physics.wasm.js` (glue della variante non-compat) | 970 KB | 136 KB | 95 KB | 142 KB |
| `jolt-physics.wasm.wasm` | 2 028 KB | 747 KB | 512 KB | 710 KB |
| `public/data/fardella.json` | 98 KB | 30 KB | 25 KB | — |

Tre fatti emersi leggendo il codice:
- **La variante compat non usa base64.** Il WASM è una stringa binaria decodificata byte per byte (funzione `caa`
  nel sorgente di `jolt-physics.wasm-compat.js`), poi passata a `WebAssembly.instantiate` su un buffer.
  L'overhead è circa +12% grezzo (2,27 MB contro 2,03 MB) e solo **+3% gzip** (912 KB contro 136 + 747 = 883 KB).
  Separare il WASM risparmia quindi poco in byte; il guadagno vero è in CPU, memoria e cache (§3.2).
- **L'avvio è tutto in serie** (`src/main.ts`): `await initJolt()`, poi `await renderer.init()`,
  poi `fetch('/data/fardella.json')`. Il JSON parte solo dopo che 4,5 MB di JS sono stati scaricati, analizzati ed eseguiti.
- **Il service worker passa prima dalla rete** e Cloudflare serve gli asset con
  `Cache-Control: public, max-age=0, must-revalidate` più un ETag [4]. Ogni visita successiva costa quindi un round trip
  di convalida (304) per asset, e ogni deploy fa riscaricare l'intero chunk da 1,2 MB.

Stima per oggi su Slow 4G: 1,18 MB ÷ 200 KB/s ≈ 5,9 s di solo trasferimento, più ~0,8 s di connessione,
più la CPU in serie (parsing di 4,5 MB di JS, compilazione del WASM senza streaming, round trip del JSON).
Totale **≈ 7,5–9 s al primo frame giocabile**, da misurare.

## 3. Leve, ordinate per guadagno/costo

### 3.1 Avvio in parallelo + preload del JSON della città — costo minimo
- Avviare insieme `initJolt()`, `renderer.init()` e il `fetch` del JSON con `Promise.all`, e aggiungere
  `<link rel="preload" href="/data/fardella.json" as="fetch" crossorigin>` in `index.html`.
  Il JSON e l'init di WebGPU si sovrappongono così al download e alla compilazione di Jolt.
- Risparmio: 0 KB; **−0,3/−1 s** (un round trip e 30 KB tolti dalla coda, più l'init WebGPU in parallelo). Complessità: poche righe.
- Rischi: nessuno noto; `__game.ready` resta dopo il primo frame.

### 3.2 WASM separato (`jolt-physics/wasm` invece di `/wasm-compat`) — costo basso, guadagno in CPU e cache
- La glue carica `new URL("jolt-physics.wasm.wasm", import.meta.url)` (letto nel sorgente). In build Vite riconosce
  questo schema statico e produce un asset con hash [5]; sopra `assetsInlineLimit` il `.wasm` resta un file a parte [6].
- La glue usa `WebAssembly.instantiateStreaming`, con ripiego automatico su ArrayBuffer se lo streaming fallisce
  (letto nel sorgente). Lo streaming è il modo più efficiente di caricare un WASM [7]: Chrome compila
  (Liftoff) mentre i byte arrivano [8].
- **Cache del codice compilato**: Chrome mette in cache il codice nativo dei moduli ≥ ~128 KB caricati con le API
  streaming e a URL stabile. Nelle visite successive salta la compilazione [8]. Il nostro modulo è 2 MB.
- Risparmio: −29 KB gzip / −23 KB brotli (−238 KB di JS grezzo da analizzare); la compilazione si sovrappone al download.
  Stima **−0,5/−1 s** sulla prima visita con CPU 4× (da misurare), di più nelle visite successive.
- Rischi:
  - MIME: `instantiateStreaming` rifiuta risposte senza `application/wasm` [7]. Wrangler sceglie il MIME
    dall'estensione [4] e la sua tabella mappa `wasm → application/wasm` (verificato in `node_modules/wrangler/wrangler-dist/cli.js`).
    Il ripiego della glue copre comunque un MIME sbagliato.
  - iOS Safari: `instantiateStreaming` e `compileStreaming` ci sono da Safari iOS 15 [9].
  - In sviluppo il pre-bundling delle dipendenze potrebbe rompere il percorso del `.wasm`.
    Da provare con `vite dev`; eventuale rimedio: `optimizeDeps.exclude: ['jolt-physics']` (non verificato).
  - È una "decisione fissa" in `CLAUDE.md` (`wasm-compat`): va aggiornata lì. Il kit `src/physics/` riceve l'oggetto
    `Jolt` già pronto, quindi non cambia.

### 3.3 Cache per le visite successive: service worker cache-first sugli asset con hash + `_headers` — costo basso
- Gli URL con hash non cambiano mai contenuto: web.dev raccomanda `max-age=31536000` (con `immutable` opzionale)
  per gli URL versionati e `no-cache` + ETag per l'HTML [10]. Su Workers si fa con un file `_headers` nella
  cartella degli asset (`public/_headers`), che può sovrascrivere i default [4].
- Nel `sw.js`: cache-first per `/assets/*`, rete-prima invariata per HTML, `sw.js` e `/data/*`;
  in `activate` vanno cancellate le voci di `/assets/*` non più referenziate, altrimenti la cache cresce a ogni deploy.
  **Il precache all'install non serve**: il fetch handler mette già in cache tutto alla prima visita, e un precache
  in un SW scritto a mano richiede la lista dei file con hash (plugin di build), cioè complessità senza guadagno oggi.
  web.dev indica cache-first proprio per app shell e risorse comuni [11].
- Risparmio: visite successive **0 KB e 0 round trip**, funziona su rete instabile; con §3.4 un deploy fa riscaricare
  solo il chunk cambiato.
- Rischi: iOS Safari cancella la cache dei service worker dopo 7 giorni di uso di Safari senza interazione col sito.
  Le web app aggiunte alla schermata Home hanno un contatore proprio [12], un motivo in più per spingere l'installazione PWA.

### 3.4 Code splitting con rolldown — costo basso, guadagno solo dopo i deploy
- Vite 8 usa rolldown 1.3: `build.rolldownOptions.output.codeSplitting.groups` (`manualChunks` e `advancedChunks`
  sono deprecati, letto nei tipi in `node_modules/rolldown`). Servono tre gruppi: `three`, `jolt` (glue) e il codice nostro.
- Alla prima visita i byte non cambiano: con HTTP/2 i chunk arrivano in parallelo sulla stessa banda.
  Dopo un deploy che tocca solo `src/` (60 KB grezzi oggi) si riscaricano ~15–20 KB invece di 1,2 MB.
- Cosa si può caricare dopo il primo frame: **oggi niente di pesante**, perché fisica, renderer e città servono tutti
  per guidare. In futuro: audio, menu, altre città, effetti, con `import()` dinamico dopo il primo frame.
- Rischi: pochi; nessun `modulepreload` da gestire a mano (Vite lo genera già, vedi `dist/index.html`).

### 3.5 Schermata di caricamento con avanzamento + compilazione shader anticipata — costo basso, guadagno percepito
- HTML+CSS inline in `index.html` (già ~6 KB): appare dopo un round trip e fissa l'LCP ben sotto 2,5 s [2].
- Avanzamento **a tappe** (codice, fisica, grafica, città), non in byte: Cloudflare può togliere il `Content-Length`
  dalle risposte compresse [13], quindi una barra basata sui byte non è affidabile.
- Prima del primo frame chiamare `await renderer.compileAsync(scene, camera)`: senza, il primo frame si blocca
  a compilare gli shader (skill `threejs-performance`).

### 3.6 Compressione Cloudflare: prima misurare, poi eventualmente pre-comprimere — costo medio
- Cloudflare comprime `application/javascript`, `application/wasm` e `application/json` se il browser lo accetta,
  solo per risposte 200 (oppure 403/404) [13]. Algoritmo predefinito per piano: **Free → Zstandard**, Pro/Business → Brotli,
  Enterprise → Gzip [13]. Il livello di compressione non è documentato. La doc degli asset statici dei Workers
  non parla di compressione né di file pre-compressi [4][14]; che la compressione di zona valga anche lì è un'inferenza da verificare.
- zstd: Chrome Android 123+, Firefox 126+, Safari iOS 26.3+ [9]; i browser più vecchi ricevono brotli o gzip [13].
- Misura locale: zstd -3 sul chunk attuale dà 1 163 KB (≈ gzip -9), brotli 11 dà 848 KB (**−28%**).
  Se l'edge comprime a un livello basso, si perdono ~300 KB, cioè ~1,5 s su Slow 4G.
- Verifica dopo il deploy: `curl -sH 'Accept-Encoding: br' -o /dev/null -w '%{size_download}\n' https://…/assets/<file>`
  (e la stessa prova con `zstd` e `gzip`).
- Se conviene: pre-comprimere in build (`.br`) e servirli con `Content-Encoding: br` da un Worker con
  `run_worker_first` [4]. Rischio di doppia codifica o di header sbagliati: le Compression Rules esistono anche sul
  piano Free ma richiedono un dominio proxato [15]. Complessità e rischio medi: solo se la misura lo giustifica.

### 3.7 Tree-shaking di three/webgpu — margine scarso
- Il tree-shaking funziona già: le sorgenti `three.core.js` + `three.webgpu.js` pesano 554 KB gzip, nel bundle three
  + codice nostro ~264 KB gzip. `WebGPURenderer` porta con sé il sistema a nodi/TSL, il backend WGSL e il ripiego
  WebGL2: non si possono togliere senza abbandonare `three/webgpu`, che è una decisione fissa.
- Passare a `WebGLRenderer` (three classico) eliminerebbe il sistema a nodi. Il risparmio non è misurabile senza build
  ed è in conflitto con il ticket WebGPU: **non raccomandato**.

### 3.8 Caricamento progressivo della città — non ora
- `fardella.json` pesa 30 KB gzip (2,5% del totale): dividerlo non sposta nulla. Diventa una leva quando la pipeline
  Blender produrrà città da centinaia di KB: allora si carica prima il tassello di partenza e il resto in streaming.

### 3.9 Ultima risorsa: Jolt più piccolo
- Il `.wasm` (512 KB brotli) è il blocco più grande. Una build personalizzata di JoltPhysics.js senza le funzioni
  inutilizzate potrebbe ridurlo, ma richiede la toolchain Emscripten e va mantenuta. Da considerare solo se dopo §3.6
  si resta sopra la soglia.

## 4. Raccomandazione: passi in ordine

| # | Passo | Prima visita (Slow 4G, stima) | Visite successive |
|---|---|---|---|
| 0 | Oggi | ~1,18 MB, ≈ 7,5–9 s | 4 round trip di convalida; dopo un deploy 1,2 MB |
| 1 | Avvio in parallelo + preload del JSON (§3.1) | ~1,18 MB, ≈ 7–8 s | invariato |
| 2 | `jolt-physics/wasm` separato (§3.2) | ~1,15 MB, ≈ 6,5–7 s | compilazione WASM dalla cache di V8 |
| 3 | SW cache-first `/assets/*` + `_headers` immutable + 3 chunk (§3.3, §3.4) | invariata | **0 KB, ≈ 1–2 s**; dopo un deploy ~20 KB |
| 4 | Schermata di caricamento a tappe + `compileAsync` (§3.5) | LCP < 1,5 s, nessuno scatto al primo frame | idem |
| 5 | Misura della compressione reale su Cloudflare (§3.6); se l'edge resta ≈ gzip, brotli 11 pre-compresso | ~0,87 MB, **≈ 5–5,5 s** | invariato |
| 6 | Solo se serve: Jolt ridotto (§3.9) | sotto 5 s | — |

Dopo i passi 1–4 (lavoro di poche ore, rischio basso) la prima visita resta sopra 5 s, ma è dentro il limite di 8 s,
con avanzamento visibile. Le visite successive scendono sotto 2 s. Il passo 5 decide se si raggiunge l'obiettivo
di 5 s. Ogni passo va misurato sul telefono di riferimento (Chrome remote debugging, profilo "Slow 4G" + CPU 4×).

## Fonti

1. Lighthouse, *Network throttling*: https://github.com/GoogleChrome/lighthouse/blob/main/docs/throttling.md
2. web.dev, *Web Vitals* (LCP ≤ 2,5 s, 75° percentile): https://web.dev/articles/vitals
3. web.dev, *Performance budgets 101* (TTI < 5 s, 170 KB): https://web.dev/articles/performance-budgets-101
4. Cloudflare, *Workers static assets: Headers* (Cache-Control predefinito, ETag, MIME, `_headers`): https://developers.cloudflare.com/workers/static-assets/headers/
5. Vite, *Static Asset Handling* (`new URL(url, import.meta.url)`): https://vite.dev/guide/assets
6. Vite, *Features: WebAssembly* (inline sotto `assetsInlineLimit`): https://vite.dev/guide/features#webassembly
7. MDN, *WebAssembly.instantiateStreaming()*: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
8. V8 blog, *Code caching for WebAssembly developers*: https://v8.dev/blog/wasm-code-caching
9. MDN browser-compat-data 8.1.11 (`webassembly.api.instantiateStreaming_static`, `http.headers.Content-Encoding.zstd`): https://github.com/mdn/browser-compat-data
10. web.dev, *Prevent unnecessary network requests with the HTTP Cache*: https://web.dev/articles/http-cache
11. web.dev, *Service worker caching and HTTP caching*: https://web.dev/articles/service-worker-caching-and-http-caching
12. WebKit blog, *Full Third-Party Cookie Blocking and More* (limite di 7 giorni, eccezione per la schermata Home): https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
13. Cloudflare, *Content compression*: https://developers.cloudflare.com/speed/optimization/content/compression/
14. Cloudflare, *Workers static assets: Billing and limitations* / *Limits* (25 MiB per file): https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ · https://developers.cloudflare.com/workers/platform/limits/
15. Cloudflare, *Compression Rules*: https://developers.cloudflare.com/rules/compression-rules/

Fonti locali: `node_modules/jolt-physics/dist/*` (sorgente della glue), `node_modules/wrangler/wrangler-dist/cli.js`
(tabella MIME), tipi in `node_modules/rolldown/dist/shared/define-config-*.d.mts`, `src/main.ts`, `public/sw.js`, `dist/`.

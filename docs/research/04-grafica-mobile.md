# Grafica "AAA" su mobile con three WebGPU (ticket wayfinder 04)

Domanda: quali tecniche danno il salto visivo più grande restando a 60 fps su un telefono medio, e come si organizzano in preset con fallback WebGL2?

Metodo: supporto dei browser preso da fonti ufficiali (Chrome, WebKit, wiki gpuweb). Disponibilità dei moduli verificata **nel sorgente di three 0.187.0 installato** (`node_modules/three`). I costi su mobile sono **stime strutturali** (numero di passate a schermo intero, risoluzione, campioni), non misure: vanno confermate sul telefono con l'HUD fps, come chiede CLAUDE.md. Nessuna build né browser lanciati.

## 1. Supporto WebGPU su mobile oggi (dicembre 2026)

| Piattaforma | Stato | Fonte |
|---|---|---|
| Chrome Android | Attivo di default da Chrome 121 su Android 12+ con GPU Qualcomm e ARM (Mali) [1]. La wiki gpuweb aggiunge le GPU Imagination con Android 16+ (Chrome 139). Samsung Xclipse e le altre GPU sono ancora "TBD" [2] | [1][2] |
| Safari iOS / iPadOS | Attivo di default da iOS/iPadOS 26 (Safari 26) [3][2]. Su iOS 17.4–18.x c'è solo dietro flag, quindi in pratica si usa WebGL2 [4] | [2][3][4] |
| Firefox Android | Disattivato di default (serve un flag in Beta/Nightly); Mozilla prevede il lavoro su Android nel 2026 [2] | [2] |
| Samsung Internet | Supportato dalla 24 secondo caniuse [4] | [4] |

caniuse stima il supporto globale all'88,6% [4], ma su Android dipende dalla GPU e non solo dal browser. Telefoni con GPU Xclipse, Android 11 o iOS 18 restano su WebGL2: **il fallback non è un caso raro**.

### Cosa cambia col fallback WebGL2 in three r187
- `WebGPURenderer` sceglie il backend da solo: se WebGPU manca, `getFallback` crea un `WebGLBackend` e scrive in console "WebGPU is not available, running under WebGL2 backend". Con `forceWebGL: true` si forza WebGL2 [5]. Per sapere quale backend è attivo si legge `renderer.backend.isWebGPUBackend`.
- I nodi TSL compilano sia in WGSL sia in GLSL, quindi `RenderPipeline`, bloom, LUT, FXAA e simili funzionano su entrambi i backend. Nel sorgente dei nodi `tsl/display` ho trovato una sola guardia specifica di backend: SSGI richiede `rg11b10ufloat-renderable` su WebGPU [6].
- Differenze pratiche emerse dal sorgente:
  - le timestamp query GPU funzionano su WebGPU solo con la feature `timestamp-query` [7]; su WebGL serve `EXT_disjoint_timer_query_webgl2` [8], spesso assente sui telefoni;
  - il compute su WebGL passa per transform feedback, con limiti (niente indirect) [8];
  - FSR1 su WebGL non può usare `textureGather` [6].
- `SkyMesh`, `CSMShadowNode` e `RenderPipeline` dichiarano "only with WebGPURenderer". Inzaiamo usa già `WebGPURenderer`, quindi valgono anche sul backend WebGL2 [6][9].
- Cosa significa per noi: un solo codice di rendering. Il backend non decide gli effetti, li decide il **preset**. Unica regola: WebGL2 parte di default dal preset più basso.

### Un dettaglio già pagato
Con `toneMapping` diverso da `NoToneMapping`, il renderer r187 disegna già in un framebuffer intermedio `HalfFloat` e poi fa una passata di output (`needsFrameBufferTarget`, `outputBufferType = HalfFloatType`) [10]. `src/main.ts` usa ACES, quindi questo costo c'è già oggi. Passare a una `RenderPipeline` (nuovo nome di `PostProcessing` da r183 [11]) aggiunge solo il costo degli effetti, non quello della catena.

## 2. Tecniche ordinate per "resa visiva per ms di GPU" su mobile

Il "Costo" è stimato, e va misurato prima di adottare la tecnica. Ricordo che su mobile la banda di memoria e il fill rate sono il limite principale: Arm parla di circa 3 W di budget sostenibile [12], e Android raccomanda di renderizzare a risoluzione ridotta e lasciare lo scaling all'hardware [13].

| # | Tecnica | Modulo in r187 | Costo stimato | WebGL2 | Resa |
|---|---|---|---|---|---|
| 1 | **IBL / environment map** (`scene.environment` + PMREM) | `PMREMGenerator` (export di `three/webgpu`), `RoomEnvironment` in `examples/jsm/environments/`, `HDRLoader`, `UltraHDRLoader` | ≈0 per frame: il PMREM si genera una volta, poi bastano poche letture di texture per pixel | sì | Altissima: oggi la carrozzeria (`metalness 0.6/0.8` in `car.ts`) non ha niente da riflettere |
| 2 | **Materiali**: vernice con `clearcoat`, cerchi metallici, `roughness` variabile | `MeshPhysicalNodeMaterial` (`clearcoat`, `anisotropy`, ...) [14] | basso, e solo sui pixel dell'auto (un lobo speculare in più) | sì | Alta: è il "look GT" della carrozzeria |
| 3 | **Tone mapping + color grading** | `AgXToneMapping` / `NeutralToneMapping` (costanti 6/7), `lut3D()` in `Lut3DNode.js` + `LUTCubeLoader` | ≈0: `Lut3DNode` non crea una passata propria, si fonde nell'output (0 QuadMesh nel sorgente) | sì | Alta: dà un'identità di colore (luce siciliana calda) |
| 4 | **Cielo + nebbia coerenti** | `SkyMesh` (Preetham, TSL) [9]; `scene.fog` oppure `fog()`, `rangeFogFactor()`, `densityFogFactor()` in `nodes/fog/Fog.js` (per la nebbia d'altezza) | ≈0: matematica per fragment, nessuna passata | sì | Media-alta: dà profondità e nasconde il limite del mondo |
| 5 | **Asfalto bagnato "finto"**: roughness bassa a chiazze + normal map + riflesso dell'environment | `MeshStandardNodeMaterial` con `roughnessNode` / `normalNode` (TSL) | basso (solo shader) | sì | Alta con l'IBL del punto 1; non riflette gli oggetti della scena |
| 6 | **Ombre ben dimensionate** | `DirectionalLight.shadow`, `PCFShadowMap` (`PCFSoftShadowMap` deprecato da r186 [15]), `VSMShadowMap` | costo proporzionale a `mapSize²` e al numero di caster ridisegnati; VSM aggiunge 2 passate di blur [16] | sì | Media: oggi 1024 su ±60 m va già bene |
| 7 | **Bloom** | `bloom()` in `BloomNode.js`: metà risoluzione, 5 livelli di mip, blur per livello | medio: una decina di passate piccole, molto meno di una passata a piena risoluzione | sì (render target half-float: da verificare sui telefoni WebGL2) | Alta per l'effetto "AAA": fari, riflessi, boost |
| 8 | **Senso di velocità** | `radialBlur()` (inline, 16–64 campioni, senza velocity) oppure `motionBlur()` (inline, ma richiede la velocity in MRT dalla passata scena) | radial: medio (campioni a piena risoluzione); motion: medio-alto (un attachment in più = banda) | sì | Alta per un gioco alla Burnout, da usare solo durante il boost |
| 9 | **Anti-aliasing** | MSAA (`antialias: true`, già attivo); `fxaa()` (1 passata, vuole input sRGB [6]); `smaa()` (3 render target); `traa()` / `taau()` (temporali, servono velocity e niente MSAA [6]) | MSAA: basso sui GPU a tile, perché i campioni restano on-chip [12]; FXAA: basso; SMAA: medio; TRAA: medio-alto | sì | MSAA resta la scelta migliore su mobile; TAAU solo se serve upscaling |
| 10 | **Ombre a cascata** | `CSMShadowNode` (3 cascate di default) [17] | alto: N cascate = N ridisegni dei caster | sì | Media: ombre nitide vicino e lontano |
| 11 | **Riflessi reali dell'asfalto** | `reflector()` planare (`ReflectorNode`, `resolutionScale`) [18]; oppure `ssr()` | reflector: ridisegna tutta la scena (anche a 0.25–0.5 di scala); SSR: ray-march fino a 64 passi, e serve `reflectNonMetals: true` perché l'asfalto non è metallo [6] | sì | Alta visivamente ma costosa: solo preset alto |
| 12 | **Riflessi dinamici dell'auto** | `CubeCamera` + PMREM | molto alto se aggiornata ogni frame (6 rendering della scena); accettabile a 64–128 px ogni N frame | sì | Medio: l'IBL statico copre già l'80% |
| 13 | **AO / GI** | `ao()` (GTAO, 16 campioni, piena risoluzione di default), `SSAONode` (metà risoluzione), `ssgi()` | alto: servono normali in MRT e 2 passate a schermo intero | sì (SSGI richiede una feature WebGPU [6]) | Bassa per una città vista a 200 km/h: si può "cuocere" nei vertex color in Blender (ticket 02/03) |

Regola pratica per i GPU a tile: ogni passata a schermo intero costa un giro in DRAM [12]. Gli effetti "inline" (LUT, radial/motion blur, chromatic aberration) si fondono nell'output e sono quasi gratis. Gli effetti con QuadMesh e render target propri (bloom, SMAA, GTAO, SSR, TRAA) sono quelli che pesano.

## 3. Tre preset

Il fallback WebGL2 parte sempre da **Basso**; da lì può salire con il controllo automatico.

| Voce | Basso | Medio (target "telefono medio") | Alto |
|---|---|---|---|
| Risoluzione (`pixelRatio`) | 1.0, scala dinamica 0.7–1.0 | 1.25, scala dinamica 0.75–1.0 | 1.5 (tetto attuale), scala dinamica 0.85–1.0 |
| IBL PMREM + clearcoat + LUT + AgX | sì | sì | sì |
| Cielo + nebbia | sì | sì (+ nebbia d'altezza) | sì |
| Asfalto bagnato | finto (roughness/normal + env) | finto | finto + `reflector()` a 0.35 solo sulla strada, oppure SSR |
| Ombra sole | 512, ±40 m, aggiornata a frame alterni | 1024, ±60 m | `CSMShadowNode` 2–3 cascate, 2048 |
| AA | nessuno o FXAA | MSAA 4x | MSAA 4x (o TRAA se c'è velocity) |
| Bloom | no | sì (`strength` moderata) | sì |
| Blur velocità | no | `radialBlur` solo in boost, 16 campioni | `motionBlur` con velocity |
| CubeCamera auto | no | no | 128 px, ogni 4 frame |
| AO / SSGI | no | no | no (cotta negli asset) |

### Scelta automatica
1. **Partenza**: preset salvato in `localStorage`; se manca, Basso su WebGL2 e Medio su WebGPU.
2. **Compilazione prima della misura**: `renderer.compileAsync(scene, camera)` evita che gli stalli di compilazione degli shader falsino le misure (vedi la skill `threejs-performance`).
3. **Misura** (3–5 s di guida reale, primi frame scartati): si guarda la **mediana e il 90° percentile** del frame time, non la media.
   - Se il p90 supera 18 ms, si scende di un preset.
   - Se sta stabilmente sotto 12 ms, si può provare il preset superiore.
   - Attenzione: `requestAnimationFrame` è legato al vsync, quindi a 60 Hz un frame da 16,7 ms "pieno" non dice quanto margine resta. Dove c'è `timestamp-query` (`trackTimestamp: true` + `resolveTimestampsAsync`) si legge il tempo GPU vero [7]; altrimenti si scala la risoluzione verso il basso e si guarda se gli fps reggono.
4. **Durante la gara si tocca solo la risoluzione**: `scenePass.setResolutionScale(s)` [19] regola la risoluzione in continuo, con isteresi. Cambiare preset vuol dire cambiare `outputNode` (`renderPipeline.needsUpdate = true`), cioè ricompilare: si fa solo in pausa o al caricamento.
   - Il thermal throttling arriva dopo minuti [13], per questo il controllo deve restare attivo per tutta la sessione.
5. **Override manuale** nel menu (Basso / Medio / Alto / Auto), con testi IT + EN.

## 4. Raccomandazione per Inzaiamo (in ordine)

1. **IBL + materiali**: `PMREMGenerator` + `RoomEnvironment` (o un HDR di cielo libero da licenze) in `scene.environment`; `MeshPhysicalNodeMaterial` con `clearcoat` per la carrozzeria; `AgXToneMapping` / `NeutralToneMapping` da confrontare con ACES. Costo ≈0, salto visivo massimo.
2. **`RenderPipeline` con bloom + `lut3D` + `radialBlur` in boost**: la catena HDR c'è già, quindi si paga solo il bloom a metà risoluzione. Insieme al punto 1 è il "look" Burnout/NFS.
3. **Asfalto bagnato finto + cielo/nebbia coerenti**: `roughnessNode` a chiazze + normal map sulla strada, `SkyMesh` o un gradiente, nebbia con il colore dell'orizzonte.
4. **Sistema di preset + risoluzione dinamica** (sezione 3). Va fatto prima di aggiungere CSM, `reflector()` o SSR, che arrivano solo nel preset Alto e solo dopo una misura su un telefono medio reale.

Da non fare su mobile: GTAO/SSAO/SSGI in tempo reale (meglio cuocere l'AO negli asset), CubeCamera a ogni frame, SMAA/TRAA al posto dell'MSAA sui GPU a tile.

## Fonti

1. Chrome for Developers, "What's New in WebGPU (Chrome 121)": https://developer.chrome.com/blog/new-in-webgpu-121
2. gpuweb wiki, "Implementation Status": https://github.com/gpuweb/gpuweb/wiki/Implementation-Status
3. WebKit blog, "News from WWDC25: Safari 26 beta": https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/
4. caniuse, WebGPU: https://caniuse.com/webgpu
5. three r187, `src/renderers/webgpu/WebGPURenderer.js`: https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/WebGPURenderer.js
6. three r187, nodi di post-processing `examples/jsm/tsl/display/` (BloomNode, SSRNode, GTAONode, SSAONode, SSGINode, TRAANode, TAAUNode, FXAANode, SMAANode, FSR1Node, Lut3DNode, MotionBlur, radialBlur): https://github.com/mrdoob/three.js/tree/r187/examples/jsm/tsl/display
7. three r187, `src/renderers/webgpu/WebGPUBackend.js` (timestamp-query): https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/WebGPUBackend.js
8. three r187, `src/renderers/webgl-fallback/WebGLBackend.js`: https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl-fallback/WebGLBackend.js
9. three r187, `examples/jsm/objects/SkyMesh.js`: https://github.com/mrdoob/three.js/blob/r187/examples/jsm/objects/SkyMesh.js
10. three r187, `src/renderers/common/Renderer.js` (`needsFrameBufferTarget`, `outputBufferType`): https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/Renderer.js
11. three r187, `src/renderers/common/PostProcessing.js` e `RenderPipeline.js`: https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/RenderPipeline.js
12. Arm, "Console quality game rendering on mobile" (MSAA on-chip, banda, ~3 W): https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/console-quality-game-rendering-on-mobile ; Arm GPU Best Practices Developer Guide: https://developer.arm.com/documentation/101897
13. Android Developers Blog, "Using the hardware scaler for performance and efficiency": https://android-developers.googleblog.com/2013/09/using-hardware-scaler-for-performance.html ; Android, "Optimize power efficiency" (Thermal API): https://developer.android.com/games/optimize/power
14. three r187, `src/materials/nodes/MeshPhysicalNodeMaterial.js`: https://github.com/mrdoob/three.js/blob/r187/src/materials/nodes/MeshPhysicalNodeMaterial.js
15. three r187, `src/constants.js` (PCFSoftShadowMap deprecato r186, AgX/Neutral): https://github.com/mrdoob/three.js/blob/r187/src/constants.js
16. Skill del repo `.claude/skills/threejs-performance/SKILL.md` (sezioni Fill Rate e Shadow maps)
17. three r187, `examples/jsm/csm/CSMShadowNode.js`: https://github.com/mrdoob/three.js/blob/r187/examples/jsm/csm/CSMShadowNode.js
18. three r187, `src/nodes/utils/ReflectorNode.js`: https://github.com/mrdoob/three.js/blob/r187/src/nodes/utils/ReflectorNode.js
19. three r187, `src/nodes/display/PassNode.js` (`setResolutionScale`): https://github.com/mrdoob/three.js/blob/r187/src/nodes/display/PassNode.js

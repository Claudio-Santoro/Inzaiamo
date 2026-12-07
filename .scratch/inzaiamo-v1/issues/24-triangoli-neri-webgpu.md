# Triangoli neri nel cielo sul telefono (WebGPU)

Type: bug
Status: resolved
Quando: settimana del 2026-12-07 (decisione dell'utente)

## Question

Nel video dell'utente (`video1Inzaiamo.mp4`, telefono, WebGPU, 61-63 fps) compaiono difetti neri:
- 0:20-0:30 e 2:00-2:10: fila di triangoli neri a dente di sega nel cielo, in alto a destra, vicino a un palazzo basso;
- 2:30-2:40: un blocco nero in alto a destra;
- 4:40: punte nere verticali in alto a sinistra.

Sul computer non si sono mai visti, perché le prove usano il rendering software WebGL2. Sospetto: compare solo in
WebGPU. Sembra una striscia di geometria vicina alla camera con metà dei triangoli neri, quindi normali o facce
rovesciate in un materiale `DoubleSide`, o una scarpata o un muro.

Da fare:
1. Riprodurlo in Chromium con WebGPU e adattatore software (`--enable-unsafe-webgpu`), nei punti del video.
2. Se non si riproduce, chiedere all'utente uno screenshot dal telefono con la minimappa visibile.
3. Trovare la mesh, correggerla e verificare sul telefono.

Fatto quando: nessun triangolo nero rifacendo lo stesso giro sul telefono.

## Answer

Il cielo (`SkyMesh`) veniva scartato a tile sul far plane in WebGPU per errori di 1 ULP su `z = w`; ora scrive `z = 0,9999 w`, senza depth test e con scala 1800 dentro `camera.far`. Confermato sul telefono il 2026-12-07.

## Comments

- 2026-12-05: **Causa individuata dai frame di `video1Inzaiamo.mp4` (`0:23`, `0:29`, `2:05`, `2:39`, `4:42`) e fix applicato in `src/sky.ts` e `src/main.ts`:**
  - In tutti e 4 gli episodi del video (`a-06`, `a-19`, `f-000205`, `z-000205.3`, `b-20`, `c-13`), edifici, lampioni, strade e terreno restano davanti al difetto: scompare **solo il cielo (`SkyMesh`)**, lasciando scoperto il nero di fondo `#0d0f14` lungo bordi a tile `64×64` e lungo gli spigoli del cubo.
  - Causa radice: `SkyMesh` in Three.js (`examples/jsm/objects/SkyMesh.js` righe 222 e 393) scrive `position.z = position.w` (`z_ndc = 1.0` esatto) lasciando `depthTest = true`, e aveva `scale = 4000` (vertici a `3464 m > camera.far 2500`) + `frustumCulled = true`. Su WebGPU/Vulkan (NDC Z in `[0, 1]`, GPU mobile tile-based Mali/Adreno), errori di arrotondamento di `1 ULP` lungo le facce del cubo producono `z > w` e scartano interi tile o triangoli del cielo (triangoli a dente di sega o blocchi neri).
  - Fix applicato in `src/sky.ts` e `src/main.ts`:
    - `skyMat.vertexNode` avvolto per scrivere `p.z = p.w * 0.9999` (margine > 800 ULP dal far plane `1.0`, anche per `nightDome` così popola correttamente il PMREM);
    - `depthTest = false`, `depthWrite = false`, `frustumCulled = false` sia su `SkyMesh` sia su `nightDome`;
    - scala ridotta a `1800` (vertici del cubo a `1559 m < camera.far 2500`) e `sky.follow(camera.position)` invece di `car.mesh.position`.
  - Verifiche in locale: `npm run build` OK, verifica visiva `Pomeriggio` pulita (`tmp-vista/t24/verify-day.png`), `npm test` 5/5 verdi (`difetti della rete: 2410`). **Da confermare sul telefono WebGPU dopo il deploy per chiudere il ticket.**
- 2026-12-07: **Confermato dall'utente sul telefono WebGPU**: rifacendo il giro del video i triangoli neri non compaiono più. Ticket chiuso.

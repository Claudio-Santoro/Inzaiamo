# Triangoli neri nel cielo sul telefono (WebGPU)

Type: bug
Status: open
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

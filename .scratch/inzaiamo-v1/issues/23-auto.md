# Auto del gioco: modelli Fuat, Porcedes, Simasuki, Tanky

Type: task
Status: claimed

## Question

Quattro auto ispirate a modelli reali, con forme proprie, senza loghi e con nomi inventati (decisione dell'utente):
- Fuat, dalla Panda 4x4 del 1980: la bilanciata;
- Porcedes, dalla A35: la veloce;
- Simasuki, dalla Jimny: tank;
- Tanky, dalla berlina A4 del 2004: tank.

Modellate in Blender e caricate in GLB. Le ammaccature di `dentCar` devono restare visibili.
Prima la grafica: la fisica (`TUNE`) resta quella misurata nel ticket 01. Ruote, passo e carreggiata vengono da lì.
Statistiche diverse per auto vanno rimisurate (CLAUDE.md).
Fatto quando: le quattro auto sono nel gioco, ciascuna con ≤ 15k triangoli, e lo scatto prima/dopo è registrato.
Prima auto: la Fuat (pilota).

## Comments

- 2026-12-03, branch `wayfinder/23-auto`, commit `2f90053`. **Fuat pilota nel gioco.**
  - Modello costruito in Blender via script: fiancata estrusa con passaruota squadrati, remesh "sharp" (depth 5) per
    avere vertici fitti per `dentCar`.
  - Una mesh per materiale: Paint, Glass, Trim, Lamp, Tail. `carModel.ts` la carica con top-level await e la clona
    (geometria per auto); vernice ed emissione si danno in codice.
  - Misure: ~2,8k triangoli, 19 KB gzip; fisica e `TUNE` invariati; `npm test` 4/4.
  - Insidie:
    - le scatole create con l'asse Y specchiato hanno le facce rovesciate (`recalc_face_normals`);
    - i vetri piani vanno girati verso l'esterno.
  - Il lunotto quasi verticale, guidando contro il sole basso, riflette il disco del sole e sembra grigio: è il
    riflesso, non un errore.
  - Da fare: il traffico usa ancora la berlinetta procedurale (`bakeCar`), ci vorrà una versione leggera per auto;
    poi Porcedes, Simasuki e Tanky.

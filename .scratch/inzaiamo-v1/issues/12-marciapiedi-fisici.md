# Marciapiedi fisici: l'auto rolla fino a 61°

Type: prototype
Status: resolved

## Question

Come si sale su un marciapiede alto 15 cm senza che l'auto si inclini in modo assurdo? Oggi i marciapiedi di `src/streets.ts` sono solo grafica: l'auto li attraversa affondando di 15 cm.

## Cosa sappiamo (2026-12-03)

Banco: branch `wayfinder/12-cordolo`, `node tmp-vista/kerb.mjs` con `npm run dev` acceso. Strada dritta sintetica, l'auto accelera e poi sterza verso il cordolo; misura velocità al contatto e rollio massimo. Stesso percorso senza marciapiede: rollio massimo 2-3°.

| Collider del marciapiede | Rollio massimo (6 prove, 55-200 km/h) |
|---|---|
| Gradino vero (parete verticale) | 47-61°, salti di 1,8-2,5 m |
| Scivolo di 0,4 m o di 1 m | 14-61°, salti di 1-1,5 m |
| Piano inclinato su tutti i 2 m, alto 15 cm | 7-61° |
| Piano inclinato alto 10 cm o 6 cm | 9-62° (non migliora) |
| Piano inclinato + discesa sul bordo esterno | 18-63° |

Mai ribaltata (il valore si ferma attorno a 61°), ma il risultato non segue l'altezza del gradino: il problema non è la geometria. Ipotesi da verificare:
- gli aiuti arcade (`ASSIST` in `src/car.ts`) applicano fino a 48 m/s² laterali anche quando metà delle ruote non tocca, e la spinta laterale alle gomme fa da leva sul rollio;
- la sfera di contatto delle ruote (`VehicleCollisionTesterCastSphere` nel kit) sugli spigoli della mesh.
Se si toccano `ASSIST` o il kit, la guida va rimisurata (CLAUDE.md).

## Answer

**Causa: la sfera con cui il kit cerca il terreno sotto le ruote** (`VehicleCollisionTesterCastSphere`). Sugli spigoli del cordolo la sfera tocca di lato e la sospensione spinge l'auto di traverso. Gli aiuti arcade non c'entrano: senza `ASSIST` il rollio arrivava ancora a 61°.

| Contatto ruote | Cordolo | Rollio massimo (6 prove, 55-200 km/h) |
|---|---|---|
| Sfera (kit) | gradino vero | 13-61° |
| Sfera, aiuti spenti | piano inclinato | 7-61° |
| Cilindro | piano inclinato | 6-62° |
| **Raggio** | piano inclinato | 6-7° |
| **Raggio** | **gradino vero** | **4-6°** |

Soluzione (2026-12-03):
- `src/car.ts` sostituisce il tester del kit con `VehicleCollisionTesterRay` (pendenza massima 80°). Il kit resta invariato: si cambia dall'esterno sul `constraint`.
- Guida rimisurata sulla pista piatta con la `car.ts` vera, sfera contro raggio: 0-100 in 3,67 s, imbardata a 30/60/90 km/h, raggio, deriva e derapata col freno a mano identici (differenze ≤ 0,1°).
- I marciapiedi di `src/streets.ts` sono anche collisioni, con lo stesso gradino verticale di 15 cm che si vede. Si costruiscono subito (~150 ms su desktop) perché la fisica dev'essere uguale su tutti i dispositivi dal primo passo.
- Determinismo: Chromium, Firefox e WebKit ancora identici al bit (nuova impronta `9281ea17859ccf11`, il percorso di prova ora sale sui marciapiedi).
- Banchi (cordolo e guida) sul branch `wayfinder/12-cordolo`.

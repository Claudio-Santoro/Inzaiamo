# Marciapiedi fisici: l'auto rolla fino a 61°

Type: prototype
Status: open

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

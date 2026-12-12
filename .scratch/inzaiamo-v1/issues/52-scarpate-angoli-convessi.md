# Scarpate agli angoli convessi dei marciapiedi in salita

Type: task
Status: open

## Question

Dopo il ticket 50 restano 3 difetti oltre 2 m nell'abitato, tutti "scarpata": un triangolo di scarpata copre un
marciapiede o una banchina di un'altra parte della strada.

| Punto | Tipo | Scarto |
|---|---|---|
| (2557, −415), Via Sant'Anna; anche (2563, −410) | scarpata sopra un marciapiede | 3,30 m (2,09 m) |
| (2326, −582), Via Erice | scarpata sopra una banchina, strada più bassa di 3 m | 2,74 m |
| (3277, 53), Via San Barnaba | scarpata sopra un marciapiede | 2,00 m |

A (2557, −415) si incontrano nell'angolo convesso (2557,2, −415,4) due catene di sezioni (332 e 333 nel 12/12), con
le direzioni a ventaglio su 90°. La striscia fra le sezioni (`strip` in `embankments`) unisce punti lontani e il lato
taglia sopra l'angolo del marciapiede.

Tentativi del 12/12, tolti tutti e due:
| Tentativo | Difetti | Oltre 2 m | Nell'abitato |
|---|---|---|---|
| prima | 884 | 10 | 3 |
| `refine` con soglia 0,5 m se una sezione si ferma su un'altra strada | 900 | 5 | 2 rimasti uguali |
| `refine` a ventaglio (estremità a più di 3 m) | 886 | 5 | (2557, −415) peggiora a 5,51 m |

Da capire: come raccordare negli angoli le catene che si incontrano (un solo ventaglio ordinato per angolo, invece di
due catene che si sovrappongono).

Strumenti (in `tmp-vista/`): `t50-tri.mjs x,z` (triangoli di scarpata e duri in un punto), `t50-chain.mjs x,z r`
(sezioni delle catene vicine), `t50-rail.mjs x,z r` (pianta con parapetti), `t50-sonda.mjs`.

Fatto quando:
- nessun difetto oltre 2 m nell'abitato;
- i difetti della rete non aumentano (884);
- `npm run salita` rigenerato, nuovo `REF`, piloti al 100%, `npm test` verde.

## Comments

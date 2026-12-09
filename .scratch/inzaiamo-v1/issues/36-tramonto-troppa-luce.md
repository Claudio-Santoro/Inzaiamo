# Tramonto: meno luce, cielo rosso e sole rosso-arancio

Type: task
Status: resolved

## Question

Richiesta dell'utente del 2026-12-09: il tramonto ha ancora troppa luce. Il riferimento è il video del ticket 35
(`VID_20261208_171311.mp4`, ore 17:11, sole già sotto l'orizzonte): asfalto grigio scuro, ombre lavanda, cielo
rosa-viola, vetrine e lampioni che iniziano a contare.

Oggi il preset `sunset` di `src/sky.ts` ha:
- sole `#ff9a78` a 0,55, emisfero 1,1;
- `envInt` passato da 0,035 a 0,2 con `envElev: -2` (modifica non ancora committata nel working tree).

Aggiunta dell'utente del 2026-12-09: il tramonto lo vuole **col cielo più rosso e il sole rosso/arancione** (disco
visibile, non già sotto l'orizzonte come nel video). Quindi:
- cielo: più rosso verso l'orizzonte a ovest, che sfuma nel viola in alto (`ray`, `mie`, `turb` e il colore della
  foschia `haze`);
- sole: disco rosso-arancio basso sull'orizzonte e luce diretta dello stesso colore (`sunCol` più saturo di `#ff9a78`);
- la scena resta meno illuminata di oggi: il rosso sta nel cielo e nella luce radente, non deve tingere tutto l'asfalto
  d'arancio (il difetto corretto nel ticket 35).

Da capire quale termine illumina troppo: emisfero, ambiente PMREM, esposizione/tone mapping o riflessi. Poi va abbassato
senza tornare al tutto arancio di prima.

Attenzione:
- `src/sky.ts` ha modifiche non committate: prima di toccarlo, chiedi all'utente se sono di questa o di un'altra sessione;
- il ticket 46 (ciclo del giorno) si appoggerà su questo preset.

Fatto quando:
- cielo rosso e sole rosso/arancio visibili negli scatti;
- scatti prima/dopo sui 4 punti del ticket 35 (`node tmp-vista/t35-shot.mjs`), a confronto coi fotogrammi del video;
- `?misura` non peggiora;
- `npm test` è verde.

## Comments

## Answer

Cosa è cambiato (`src/sky.ts`, una riga in `src/city.ts`):
- **Cielo**: `SkyMesh` da solo non arriva al rosso in basso e al viola in alto. Il suo colore ora è moltiplicato per una
  tinta verticale per preset (`tint`): `#ff5a3c` all'orizzonte e `#c08ad0` in alto. Aria più torbida (`turb 12, ray 3,
  mie 0,012, mieG 0,96`) e alone del sole compresso, così resta rosso-arancio invece di diventare bianco.
- **Sole**: alto 3,5° (prima 6,5°, ma era nascosto dalle nuvole e reso bianco dalla mappatura tonale). Sopra il disco di
  SkyMesh c'è ora un disco arancio (`#ff9a40`, raggio ~1°) col bordo sfumato. La luce diretta passa da `#ff9a78` a `#ff6a3a`.
- **Meno luce**: emisfero da 1,1 a 0,95, riflessi da 0,50 a 0,35.
- **Asfalto non arancio**: la luce d'ambiente continua a nascere dal cielo neutro di `envSky` (sole a 19°). Una seconda
  mappa, generata dal cielo che si vede, serve solo ai riflessi: carrozzerie, vetri e il mare (`reflectSkyOnSea`, al 60%).
  Così il mare riflette il cielo rosso invece del ciano. Le due mappe si generano solo al cambio di atmosfera, a ogni
  frame non costano nulla. Il disco e la tinta sono spenti mentre si genera la luce d'ambiente.
- Giorno e sera sono identici al pixel a prima (PSNR infinito su m2).

Luce media degli scatti, `node tmp-vista/t35-shot.mjs` (crop 960×440; in `tmp-vista/t36/prima` e `dopo`, confronto in
`tmp-vista/t36/confronto.jpg`):

| punto | prima | dopo |
|---|---|---|
| m1 Mattarella | 37 | 33 |
| m2 Mattarella | 41 | 37 |
| f1 Fardella | 62 | 50 |
| f2 Fardella | 63 | 45 |
| s0 verso il sole | 51 | 31 |
| s1 mare (nuovo, dalla punta verso le Egadi) | 136 | 57 |

Il punto nuovo `s1-mare` (−2430, −20) è il posto dove si vedono il disco sulle Egadi e il riflesso nel mare.

Rispetto al video: lì il sole è già tramontato, mentre qui l'utente vuole il disco visibile. Asfalto grigio scuro,
ombre lavanda, vetrine e lampioni accesi come nel video.

Da verificare:
- `?misura` sul telefono: da chiedere all'utente. A ogni frame si aggiungono solo qualche operazione sul cielo e la
  seconda mappa nei riflessi, al posto della prima.
- `npm test`: 4/5. Il test di guida va in timeout (7–30 fps, load 7–11 con altre sessioni attive) e fallisce allo
  stesso modo anche sulla versione committata, quindi non dipende da questo ticket.

### Correzione del 2026-12-09 (dopo il deploy di `8293a31`)

L'utente ha bocciato il cielo rosso-viola perché **troppo scuro**. Come riferimento ha mandato un suo screenshot di una
versione precedente, dalla collina verso le Egadi: cielo azzurro-verde in alto, poi giallo e arancio-rosso
sull'orizzonte, sole piccolo sulle isole, mare arancio.

Cosa ho rifatto:
- **Cielo**: stessa aria di prima (`turb 9, ray 2,8, mie 0,018, mieG 0,88`) col sole più basso, a 1,5° (prima 6,5°).
- **Tolte** la tinta rossa-viola e il disco arancio disegnato a mano.
- **Luce della scena**: emisfero 1,1 e riflessi 0,50, come prima del ticket 36. Luce diretta `#ff8a5a`.
- **Restano** la luce d'ambiente da `envSky`, che tiene l'asfalto grigio, e la seconda mappa per i riflessi, da cui il
  mare arancio.
- Nuovo punto di scatto `h1-colle`: sulla SP31, verso le Egadi.

Luce media degli scatti (`tmp-vista/t36/chiaro`):

| punto | prima del 36 | rosso-viola | chiaro |
|---|---|---|---|
| m1 | 37 | 33 | 36 |
| m2 | 41 | 37 | 41 |
| f1 | 62 | 50 | 59 |
| f2 | 63 | 45 | 56 |
| s0 | 51 | 31 | 41 |
| s1 mare | 136 | 57 | 106 |
| h1 colle | – | – | 78 |

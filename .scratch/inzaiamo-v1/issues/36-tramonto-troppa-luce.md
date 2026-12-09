# Tramonto: meno luce, cielo rosso e sole rosso-arancio

Type: task
Status: open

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

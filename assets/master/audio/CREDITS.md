# Audio: sorgenti (ticket 29)

Anteprime HQ di Freesound (Ogg Vorbis 192 kbit/s, 48 kHz stereo), scaricate l'11/12/2026; licenza verificata sulla
pagina di ciascun suono. Da qui `scripts/build-motore.mjs` ricava i loop in `public/audio-prova/`.

| File | Suono | Autore | Licenza |
|---|---|---|---|
| `supra-dyno-496171.ogg` | "Import car revs on Chassis Dyno with Turbo" (Toyota Supra turbo al banco prova): https://freesound.org/people/editboy23/sounds/496171/ | editboy23 | Creative Commons 0 |
| `mini-contatto-669622.ogg` | "Car Engine Contact Recording-Mini Cooper S 2019_Gunning_it": https://freesound.org/people/TheLittleCrow/sounds/669622/ | TheLittleCrow | Creative Commons 0 |

Loop del motore C: `node scripts/build-motore.mjs assets/master/audio/supra-dyno-496171.ogg mix public/audio-prova supra 30.1,1.45,2.45,12.3,20.7,13.6,10.0,23.5,24.4,25.2`

## Urti (anteprime HQ scaricate l'11/12/2026, tagliate, portate a −1 dBFS di picco, Opus mono 64 kbit/s)

Solo registrazioni con provenienza dichiarata dall'autore. Scartati: il set "Foundation Sound Effects" di Pól (#385937 e
seguenti: durate da file di gioco, nessuna informazione di registrazione), suoni sintetici o derivati da altri
(squareal #237375, magnuswaker #592388, qubodup #332058, HoBoTrails #426021), `softwalls` #449062 (incidente vero ma
saturo).

| File in `public/audio-prova/` | Taglio | Suono | Autore | Licenza |
|---|---|---|---|---|
| `lamiera-1..3`, `cofano` | (dal 09/12) | mano sulla carrozzeria #798843, cofano #329516 | harrisonlace, LPA134 | CC0 |
| `schianto-int` | 3,60 s + 2,6 s | "Car Crash_INT": Peugeot 406 contro Ford KA, abitacolo di chi urta, MKH50 → 788T: https://freesound.org/people/PauliusI/sounds/346300/ | PauliusI | CC0 |
| `schianto-ext` | 3,62 s + 2,4 s | "Car Crash_EXT": lo stesso urto da fuori, MKH416: https://freesound.org/people/PauliusI/sounds/346299/ | PauliusI | CC0 |
| `vetro-1`, `vetro-2` | 2,99 s + 1,6 s; 8,62 s + 1,5 s | "kicking car window and breaking glass", Zoom H2n: https://freesound.org/people/vestibule-door/sounds/669718/ | vestibule-door | CC0 |
| `vetro-3` | 0,05 s + 1,2 s | "BROKEN CAR WINDOW": https://freesound.org/people/thecommondanger/sounds/587928/ | thecommondanger | CC0 |
| `faro` | 10,15 s + 0,9 s | "Car Headlight Smashing Inside Garage": https://freesound.org/people/tonu.muzic/sounds/877216/ | tonu.muzic | CC0 |
| `rottami-1..3` | 2,44 s, 4,76 s, 10,80 s | "Scrap metal dropping / crashing", Tascam DR-100mkIII: https://freesound.org/people/SamsterBirdies/sounds/587443/ | SamsterBirdies | CC0 |
| `crollo` | 0 s + 2,8 s | "Big falling debris (crash)", Zoom H5n: https://freesound.org/people/xkeril/sounds/703247/ | xkeril | CC0 |
| `palo` | 0,02 s + 0,25 s | "Hitting metal pole": https://freesound.org/people/colorsCrimsonTears/sounds/531378/ | colorsCrimsonTears | CC0 |
| `cartello-1` | 0,06 s + 1,6 s | "Street Sign Gong - 03", Sony PCM-D100: https://freesound.org/people/robin.kaf/sounds/711881/ | robin.kaf | CC0 |
| `cartello-2` | 0,02 s + 0,9 s | "hand hits street sign", Zoom H2n: https://freesound.org/people/FolkaHarrie/sounds/209756/ | FolkaHarrie | CC0 |

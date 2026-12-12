# Audio: sorgenti (ticket 29)

Anteprime HQ di Freesound (Ogg Vorbis 192 kbit/s, 48 kHz stereo), scaricate l'11/12/2026; licenza verificata sulla
pagina di ciascun suono. Da qui `scripts/build-motore.mjs` ricava i loop in `public/audio-prova/`.

| File | Suono | Autore | Licenza |
|---|---|---|---|
| `supra-dyno-496171.ogg` | "Import car revs on Chassis Dyno with Turbo" (Toyota Supra turbo al banco prova): https://freesound.org/people/editboy23/sounds/496171/ | editboy23 | Creative Commons 0 |
| `mini-contatto-669622.ogg` | "Car Engine Contact Recording-Mini Cooper S 2019_Gunning_it": https://freesound.org/people/TheLittleCrow/sounds/669622/ | TheLittleCrow | Creative Commons 0 |

Loop del motore C: `node scripts/build-motore.mjs assets/master/audio/supra-dyno-496171.ogg mix public/audio-prova supra 30.1,1.45,2.45,12.3,20.7,13.6,10.0,23.5,24.4,25.2`

## Urti (anteprime HQ scaricate il 12/12/2026, tagliate, portate a −1 dBFS di picco, Opus mono 64 kbit/s)

Terza serie. La prima (11/12: lamiera a mano, ferraglia, altalena, cartello) e la seconda (12/12: effetti da film della
Sunset Editorial Library) non sembravano fedeli; nel palo della seconda si sentiva una voce. Ogni taglio è passato da un
rilevatore di voce (tratti periodici fra 85 e 350 Hz con l'altezza che scivola, tarato sul vecchio palo che la conteneva).
Scartati per saturazione all'origine: "Windshield_Hit_02" (thefsoundman #118515), "Destruction_Metal_Pole" (1noxaj #586114);
per un tono basso che scivola come una voce: il palo a contatto di felix.blume #155576.

| File in `public/audio-prova/` | Taglio | Suono | Licenza |
|---|---|---|---|
| `colpo-1`, `colpo-2`, `lamiera-1..3`, `vetro-1..3` | 5,30 s + 0,6; 51,70 + 0,5; 151,05 + 1,3; 129,35 + 0,9; 159,10 + 0,8; 2,30 + 0,6; 193,20 + 0,5; 95,10 + 0,5 (passa-alto 110 Hz sulla lamiera e 150 Hz sui vetri, contro il diesel del muletto) | "school bus truck destroy crush smash window break metal bend wreck crunch with forklift": https://freesound.org/people/kyles/sounds/451665/ | CC0 |
| `schianto` | 0 s + 3,0 | "S37-34 Big auto car crash with glass" (Sunset Editorial Library): https://freesound.org/people/craigsmith/sounds/675901/ | CC0 |
| `detriti` | 9,68 s + 1,2 | "S38-23 Huge skid and good crash bits": https://freesound.org/people/craigsmith/sounds/675844/ | CC0 |
| `palo-1` | 0 s + 1,6 | "Rest Stop Metal Pole" (corrimano d'acciaio, Tascam DR-40): https://freesound.org/people/yfjesse/sounds/734237/ | CC0 |
| `faro` | 10,15 s + 0,9 | "Car Headlight Smashing Inside Garage": https://freesound.org/people/tonu.muzic/sounds/877216/ | CC0 |

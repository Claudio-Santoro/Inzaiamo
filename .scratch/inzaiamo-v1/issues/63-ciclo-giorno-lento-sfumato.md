# Ciclo del giorno più duraturo e sfumato (niente cambi di colpo)

Type: task
Status: open

## Question

Richiesta dell'utente del 2026-12-13: ciclo del giorno più duraturo e sfumato, senza cambi di colpo.

Oggi (`src/main.ts` e `src/sky.ts`, ticket 46):
- `CYCLE = 240` in `src/main.ts:430` (4 minuti di gioco per momento, 16 minuti per un giorno intero);
- in `src/sky.ts:203`, `w = THREE.MathUtils.smoothstep(f, 0.6, 1)`: ogni fase resta ferma per il 60% del suo tratto e
  poi concentra tutta la transizione nel 40% finale (~96 s);
- **cambi di colpo nel codice attuale**:
  - `src/sky.ts:220–224`: scambio secco on/off tra `SkyMesh` fisico e `nightDome` a `nightW >= 0.7`
    (`sky.visible = !isNight; nightDome.visible = isNight`), invece di una dissolvenza morbida;
  - `src/sky.ts:206–208, 237–241`: ambiente PMREM rigenerato in 8 gradini per sfumatura (`Math.round(w * 8)`), con
    passaggio netto della seconda mappa di riflesso `reflRT` (`envSky` / `isNight`) che ricompila/aggiorna `envMap` su
    auto e mare (`needsUpdate = true`);
  - `src/sky.ts:209–212, 221`: transizioni `sunset → night` e `night → morning` con salto di elevazione/azimut tra sole
    e luna (`elev 28`, `azim -52`) e interpolazione lineare dell'azimut tra mattina (`104°`) e pomeriggio (`-66°`);
  - `src/main.ts:452`: avanzamento a scatti ogni `0,25 s` (`Math.floor((simTime - cycleT0) * 4)`).

Da fare:
- **ciclo più duraturo**: allungare sensibilmente il giorno completo (proposta di partenza: 8–10 minuti per fase, ~32–40
  minuti per un ciclo intero, o pesi diversi per giorno/tramonto/notte; confermare la durata con l'utente);
- **sfumatura continua**: eliminare il plateau 60%/40% (o renderlo molto più morbido e continuo lungo tutta la giornata)
  così cielo, sole, luce direzionale, emisfero, foschia, bagnato e `nightMix` (finestre/lampioni/fari) cambino senza
  strappi;
- **transizione morbida giorno ↔ notte**: sostituire lo switch secco `sky.visible / nightDome.visible` a `nightW = 0.7`
  con una vera dissolvenza continua tra cielo fisico e volta notturna (blu notte, stelle, luna), senza problemi di
  depth/ordine di disegno sopra la scena;
- **PMREM e riflessi senza salti**: rendere impercettibili gli aggiornamenti dell'ambiente (gradini più fini o
  interpolazione tra mappe/intensità, niente stacchi su `reflRT`/`seaTex` né ricompilazioni materiali durante il ciclo)
  mantenendo leggero il costo sul telefono;
- **traiettoria continua del sole e delle ombre**: percorso coerente da est (mattina) → sud-ovest (pomeriggio) → ovest
  sulle Egadi (tramonto) → luce lunare separata di notte → alba/mattina, senza salti di direzione delle ombre;
- aggiornamento fluido legato a `simTime` (niente scatti visibili a `0,25 s`).

Vincoli: il ciclo resta ancorato a `simTime` (passi fissi, fermo in pausa, spento con `?misura`); menu `CIELO` e
`CICLO DEL GIORNO` invariati (IT + EN); nessun calo di fps né micro-stutter da PMREM sul telefono medio.

Fatto quando:
- sequenza fitta di scatti (o video velocizzato) su un ciclo completo, soprattutto su pomeriggio→tramonto,
  tramonto→sera e sera→mattina: nessuno stacco visibile di cielo, luci, ombre o riflessi su auto/mare;
- durata confermata dall'utente;
- fps e frame time (compresi i picchi PMREM) misurati sul telefono con `?misura`; `npm test` passa.

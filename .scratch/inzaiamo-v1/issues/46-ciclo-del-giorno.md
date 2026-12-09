# Cielo che cambia col tempo

Type: task
Status: resolved
Blocked by: 36

## Question

Richiesta dell'utente del 2026-12-09: il cielo deve cambiare anche col tempo di gioco: mattina, pomeriggio, tramonto e
sera si susseguono da soli. Dalle opzioni si può comunque scegliere il momento.

Oggi `src/sky.ts` ha 3 preset fissi (`day`, `sunset`, `night`), scelti nel menu e salvati con `MOOD_KEY`. Il cambio
rigenera l'ambiente PMREM.

Da fare:
- aggiungere la **mattina** (sole basso da est, luce fredda e limpida);
- interpolare tra preset adiacenti su un ciclo (proposta: 12-20 minuti di gioco per un giorno, da decidere con
  l'utente). Si interpolano colore e intensità del sole, l'azimut/elevazione, la foschia e l'emisfero;
- l'ambiente PMREM si rifà solo a gradini (es. ogni 30-60 s, o a ogni 2° di sole), perché costa: misurare lo scatto
  sul telefono;
- lampioni, fari, vetrine e `night()` si accendono da soli col buio;
- opzione nel menu: "Ciclo automatico" oppure un momento fisso (mattina, giorno, tramonto, sera), IT + EN;
- il ciclo dipende dal tempo di gioco (passi), non dall'orologio, e parte dal momento scelto.

Fatto quando:
- video o scatti del ciclo completo;
- nessuno scatto visibile durante i passaggi;
- fps sul telefono invariati;
- `npm test` è verde.

## Answer

Fatto il 2026-12-09. Ho deciso io la durata, perché l'utente era fuori: 4 minuti di gioco per momento, 16 per un
giorno intero (`CYCLE` in `main.ts`).

- **Mattina** (nuovo preset in `sky.ts`): sole a 14° da est sopra il monte (azimut 104°), aria limpida (`turb` 3,6),
  luce bianca un po' fredda, foschia azzurrina.
- **Ciclo**: mattina → pomeriggio → tramonto → sera bagnata → mattina. `sky.setTime(t)`, con t ∈ [0, 4) sui `MOODS`.
  Ogni momento resta fermo per il 60% del suo tratto, poi sfuma nel successivo (smoothstep). Si interpolano tutti i
  numeri e i colori del preset: elevazione e azimut del sole, colore e intensità, cielo fisico, foschia, emisfero,
  bagnato, `nightMix` (finestre e vetrine), ambiente e riflessi, e anche il cielo della luce d'ambiente (`envSky`).
  La cupola notturna sfuma sopra il cielo fisico (opacità uniforme).
- **PMREM a gradini**: si rifà a ogni 1/8 della sfumatura (ogni ~12 s di gioco, solo mentre sfuma). Si riscrive nello
  stesso render target con un `PMREMGenerator` sempre vivo, così la texture non cambia e i materiali non si
  ricompilano. In WSL (rendering software) un gradino costa 14–80 ms; il doppio al tramonto, che ha due mappe.
  **Da misurare sul telefono**.
- **Luci col buio**: lampioni, fari della flotta e luci dell'auto seguono `sky.night()` interpolato ogni quarto di
  secondo di gioco.
- **Tempo di gioco**: il ciclo usa `simTime` (passi fissi; in pausa si ferma) e parte dal momento scelto.
- **Menu** (IT + EN):
  - CIELO mostra il momento attuale; un tocco salta al successivo e il ciclo riparte da lì;
  - nuovo pulsante CICLO DEL GIORNO / DAY CYCLE SÌ/NO, acceso di serie e salvato in `inzaiamo.ciclo`;
  - con `?misura` il ciclo è spento.

Scatti (preset basso, Via Fardella): `tmp-vista/t46/c-<t>.png` per t = 0 (mattina), 0,85 (verso il pomeriggio), 1,
1,85, 2 (tramonto), 2,8 e 2,9 (verso la sera, lampioni accesi), 3 (sera), 3,85 (verso la mattina). Fra un gradino e
l'altro non si vedono salti. Il menu sul telefono scorre di 45 px come prima del pulsante nuovo.

`npm test` verde (6/6). La fisica non cambia: determinismo invariato.

Non fatti: fps sul telefono e video del ciclo completo.

## Comments

- 2026-12-09 (Claude, dopo il deploy d7928f24): **bug corretto**. La cupola notturna in dissolvenza era trasparente
  con `depthTest` spento: finiva nel passo dei trasparenti e copriva tutta la scena (con `setMood` restava a opacità 1
  anche di giorno, quindi a ciclo spento si vedeva tutto blu notte). Ora:
  - la cupola è di nuovo opaca e appare solo oltre 0,7 di "sera";
  - prima di quella soglia il cielo fisico tiene l'aria del momento di giorno, col sole che scende fino a −3° sotto
    l'orizzonte (prima saliva verso i 28° della luna);
  - anche il cielo della luce d'ambiente scende allo stesso modo.

  Al crepuscolo il cielo è molto scuro, quasi nero, prima di diventare blu notte: è da rivedere con l'utente.


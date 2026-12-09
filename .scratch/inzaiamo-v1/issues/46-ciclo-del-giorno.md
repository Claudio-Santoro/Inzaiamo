# Cielo che cambia col tempo

Type: task
Status: open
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

## Comments

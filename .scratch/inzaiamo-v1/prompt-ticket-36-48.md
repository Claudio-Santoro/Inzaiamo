# Prompt per i ticket 36–48 (richieste del 2026-12-09)

Un prompt per sessione: incollalo in una sessione nuova di Claude Code nella cartella del progetto. Ogni prompt rimanda
al suo ticket, dove ci sono i dettagli. L'audio resta nel ticket 29 (già aperto): c'è il suo prompt in fondo.

Ordine consigliato:
1. veloci: 36, 42, 44;
2. guida: 38, 41, 40;
3. mondo: 47, 37, 45, 46;
4. grossi: 43, 39, 48.

Prima di tutto chiudi la sessione che ha lasciato modifiche non committate in `sky.ts` e `audio.ts`.

## 36: Tramonto: meno luce, cielo rosso e sole rosso-arancio

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/36-tramonto-troppa-luce.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 37: Strade con curve strette

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/37-curve-strette.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Il ticket è ambiguo: prima riproduci e misura, poi chiedimi conferma con AskUserQuestion mostrandomi cosa hai trovato, e solo dopo cambia il codice.
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 38: Freno a mano che non funziona bene

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/38-freno-a-mano.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Il ticket è ambiguo: prima riproduci e misura, poi chiedimi conferma con AskUserQuestion mostrandomi cosa hai trovato, e solo dopo cambia il codice.
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 39: Replay da sistemare

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/39-replay.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Il ticket è ambiguo: prima riproduci e misura, poi chiedimi conferma con AskUserQuestion mostrandomi cosa hai trovato, e solo dopo cambia il codice.
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 40: Partenza con countdown e auto schierate

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/40-partenza-countdown.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 41: Ogni auto con la sua velocità e la sua salute

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/41-caratteristiche-auto.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 42: Fuat troppo grande

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/42-scala-fuat.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 43: Grafica delle auto: giocabili, rivali, traffico e sosta

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/43-grafica-auto.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
È un lavoro grosso: parti in plan mode, proponimi il piano a tappe e fermati a ogni tappa per farmi provare.
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 44: Semafori che si rompono come i pali

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/44-semafori-come-pali.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 45: Auto in sosta che si spostano negli urti

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/45-auto-in-sosta-fisica.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 46: Cielo che cambia col tempo

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/46-ciclo-del-giorno.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
È un lavoro grosso: parti in plan mode, proponimi il piano a tappe e fermati a ogni tappa per farmi provare.
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 47: Negozi: nomi inventati e distribuzione credibile

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/47-negozi-nomi-e-distribuzione.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 48: Easter egg: l'elicottero della Caserma Giannettino

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/48-elicottero-caserma.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
È un lavoro grosso: parti in plan mode, proponimi il piano a tappe e fermati a ogni tappa per farmi provare.
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

## 29: Audio: motori, sgommate, crash e mix su mobile

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/29-audio.md: impostalo a "Status: claimed" prima di iniziare e segui i suoi
criteri di "Fatto quando".
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- se cambi TUNE o ASSIST, rimisura con node scripts/guida.mjs;
- tutto ciò che tocca la fisica sta nel passo fisso: verifica il determinismo con npm run determinismo;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```


## 49: Città fedele alla mappa: zone vuote, funivia e strade

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/49-citta-fedele-mappa.md: impostalo a "Status: claimed" prima di iniziare
e segui i suoi criteri di "Fatto quando".
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- Google Maps e Street View solo per guardare: la geometria viene da OSM e dal LiDAR;
- misura gli fps del telefono con ?misura;
- testi in IT + EN;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```
## 50: Incroci ripidi e vie a quote diverse a Erice e Casa Santa

```
Rispondi in italiano. Leggi CLAUDE.md, PRODUCT.md, DESIGN.md e la mappa .scratch/inzaiamo-v1/map.md.
Lavora sul ticket .scratch/inzaiamo-v1/issues/50-incroci-ripidi-abitato.md: impostalo a "Status: claimed" prima di
iniziare e segui i suoi criteri di "Fatto quando". Leggi anche il ticket 37 (tornanti), da cui viene.
Prima riproduci e misura, poi mostrami cosa hai trovato con AskUserQuestion, e solo dopo cambia il codice.
Regole:
- un ticket per sessione: non toccare file che altre sessioni stanno modificando (controlla git status);
- verifica il determinismo con npm run determinismo e rigenera salita.bin con npm run salita;
- prima di dire "fatto" fai girare npm test;
- niente commit né deploy se non te li chiedo.
Alla fine scrivi in "## Answer" del ticket cosa hai fatto, con le misure, imposta "Status: resolved" e aggiungi una
riga in Decisions so far della mappa.
```

# Mondo visivo e HUD (impeccable)

Type: prototype
Status: resolved
Blocked by: 06

## Question

Qual è il mondo visivo di Inzaiamo (palette, tipografia, HUD, menu) che rende riconoscibile il gioco? Percorso impeccable new-work: scelta del mondo, HUD di gara, DESIGN.md.

## Answer

**Lo standard del genere**, scelto dall'utente tra tre anteprime (biglietto obliterato, targa di provincia, standard): "utilizza lo standard, andiamo sul sicuro". Riferimento di qualità: Need for Speed, Burnout, GT.
- Sistema in `DESIGN.md` (+ `.impeccable/design.json`); contratto di direzione in `.impeccable/surfaces/index-html.md`.
- Corsivo condensato Saira (OFL, istanza wdth 75, 32 KB) bianco con ombra morbida, niente pannelli; **un colore per città** (`--citta`, Trapani #ff6a00) solo su forme (tacca dell'arco, bordo del gas, focus), mai su testo piccolo.
- Costruito ora: tachimetro ad arco in basso al centro, comandi touch leggeri negli angoli bassi, giroscopio che sparisce dopo l'esito, riduzione del movimento rispettata.
- Pianificato (anteprima `standard`), da costruire con le meccaniche: posizione, giro/tempo, salute a 8 segmenti, takedown, boost.
- Revisione finale indipendente: due giri di correzioni, verdetto **ship** sulle correzioni valutate.
- Da fare: meccanismo `data-city` quando arriva la seconda città.

---
name: Inzaiamo
description: HUD di gara arcade sopra le città italiane vere; lo standard del genere fatto con cura.
colors:
  ink: "#ffffff"
  night: "#0d0f14"
  track: "rgb(255 255 255 / 0.25)"
  pad: "rgb(13 15 20 / 0.14)"
  pad-edge: "rgb(255 255 255 / 0.5)"
  pad-pressed: "rgb(255 255 255 / 0.22)"
  citta: "#ff6a00"
typography:
  display:
    fontFamily: "'Saira HUD', 'Arial Narrow', sans-serif"
    fontSize: "26cqi"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  body:
    fontFamily: "'Saira HUD', 'Arial Narrow', sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "'Saira HUD', 'Arial Narrow', sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.04em"
    fontFeature: "tnum"
  label-unit:
    fontFamily: "'Saira HUD', 'Arial Narrow', sans-serif"
    fontSize: "max(13px, 6.5cqi)"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.16em"
  label-control:
    fontFamily: "'Saira HUD', 'Arial Narrow', sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.08em"
  label-pill:
    fontFamily: "'Saira HUD', 'Arial Narrow', sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.06em"
  caption:
    fontFamily: "'Saira HUD', 'Arial Narrow', sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.2
rounded:
  circle: "50%"
  pill: "999px"
spacing:
  gutter-y: "12px"
  gutter-x: "16px"
  gap: "14px"
  controls-bottom: "44px"
  speedo-bottom: "6px"
  osm-bottom: "8px"
components:
  speedometer:
    textColor: "{colors.ink}"
    typography: "{typography.display}"
    width: "clamp(200px, 18vw, 280px)"
  speedometer-tip:
    backgroundColor: "{colors.citta}"
  speedometer-unit:
    textColor: "{colors.ink}"
    typography: "{typography.label-unit}"
  hud-meta:
    textColor: "{colors.ink}"
    typography: "{typography.title}"
  button-touch:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.ink}"
    typography: "{typography.label-control}"
    rounded: "{rounded.circle}"
    size: "76px"
  button-touch-pressed:
    backgroundColor: "{colors.pad-pressed}"
  button-gas:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.ink}"
    typography: "{typography.label-pill}"
    rounded: "14px 14px 18px 18px"
    size: "70px × 128px (pedale)"
  button-gyro:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.ink}"
    typography: "{typography.label-pill}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 18px"
  osm-attribution:
    textColor: "{colors.ink}"
    typography: "{typography.caption}"
---

# Design System: Inzaiamo

## Overview

**Creative North Star: "La strada prima di tutto"**

Inzaiamo usa lo standard del genere racing arcade (Need for Speed, Burnout, GT) fatto con cura, non reinventato. L'HUD si fa da parte: il testo è un corsivo condensato bianco che galleggia direttamente sulla scena 3D, tenuto leggibile da un'ombra morbida e non da pannelli. Un solo accento, il colore della città in cui si corre, segna ciò che è "vivo" (la punta dell'arco del tachimetro, il gas, il focus, e in futuro giro e takedown), sempre su una forma e non sul testo piccolo.

La densità è bassa e la gerarchia è netta: a colpo d'occhio la velocità, con un secondo sguardo posizione, giro e salute. Il centro dello schermo e la fascia bassa sono della strada e dei pollici; l'informazione sta ai bordi. Il tono è energico ma non caotico, né troppo serio.

Lo schermo di riferimento è un telefono medio in orizzontale (mobile-first); il desktop usa la stessa grammatica senza comandi touch.

**Key Characteristics:**
- Testo bianco corsivo condensato (Saira, larghezza 75) con ombra morbida, mai su pannello.
- Un solo colore d'accento, il colore della città (`--citta`), portato da forme: punta dell'arco, bordo del gas, anello di focus.
- Tachimetro ad arco in basso al centro, cifre grandi dentro l'arco.
- Comandi touch negli angoli bassi, sempre icona + testo: tondi, tranne GAS e FRENO che hanno la forma dei pedali veri.
- Nessuna informazione affidata solo al colore.

## Colors

Notte quasi nera, bianco puro e un accento caldo per città: una palette da gara notturna dove il colore è raro e quindi significa qualcosa.

### Primary
- **Arancio Trapani** (`citta`): il colore della città corrente. È pensato **per città** (decisione dell'utente, "ogni città la sua"), ma il meccanismo per cambiarlo (`data-city`) non è ancora costruito: oggi esiste un solo valore, Trapani, in `:root`. Ha un portatore non testuale su ogni input: la tacca sulla punta dell'arco del tachimetro (visibile anche da tastiera e su desktop), il bordo del pulsante GAS e il suo riempimento premuto (45% di mix), l'anello di focus da tastiera. In futuro anche la barra del boost; il tempo sul giro e TAKEDOWN nel mock sono testo in questo colore e vanno verificati per contrasto (vedi The Colore Su Forma Rule).

### Neutral
- **Bianco Pista** (`ink`): tutto il testo dell'HUD, l'arco pieno del tachimetro, icone e testi dei comandi.
- **Notte** (`night`): sfondo della pagina prima che la scena si carichi e `theme-color` del browser.
- **Traccia** (`track`, bianco al 25%): la parte vuota dell'arco del tachimetro; in futuro i segmenti di salute spenti e il fondo della barra boost.
- **Velo comandi** (`pad`, notte al 14%): fondo appena percettibile dei comandi touch, perché la strada resti visibile sotto i pollici.
- **Bordo comandi** (`pad-edge`, bianco al 50%): contorno di 2px dei comandi touch e del pulsante giroscopio.
- **Velo premuto** (`pad-pressed`, bianco al 22%): fondo del comando touch mentre è premuto.

### Named Rules
**The Una Città, Un Colore Rule.** Sullo schermo c'è un solo colore d'accento, quello della città. Non si aggiunge un secondo accento: rosso per i danni, verde per i bonus e simili sono vietati; lo stato si dice con forma, numero e testo.

**The Colore Su Forma Rule.** Il colore città sta su tratti, bordi e anelli, non sul testo: l'unità KM/H era arancio ed è tornata bianca per contrasto. Un testo nel colore città entra solo se regge il contrasto sulla scena con l'ombra testo.

**The Mai Solo Colore Rule.** Ogni informazione portata dal colore è ripetuta da testo, numero, icona o forma (salute in segmenti + "6/8", comandi con icona + etichetta). Un HUD in scala di grigi deve restare completo.

## Typography

**Display Font:** Saira HUD (Saira corsivo, OFL; istanza con larghezza 75, pesi 500-800, sottoinsieme latino, file `public/fonts/saira-hud.woff2`) con fallback Arial Narrow, sans-serif.

**Character:** una sola famiglia, sempre corsiva e condensata: la velocità è nella forma stessa delle lettere. Il peso fa la gerarchia (800 per i numeri grandi, 600 per il resto, 500 per le note legali).

### Hierarchy
- **Display** (800, 26% della larghezza del tachimetro, interlinea 1, tracking -0.02em, cifre tabellari): i km/h dentro l'arco. Si ridimensiona con il tachimetro (container query).
- **Body** (600, 15px, 1.2): base dell'HUD.
- **Title** (600, 14px, tracking 0.04em, cifre tabellari): riga in alto a sinistra con fps e aiuto tastiera.
- **Label unità** (600, almeno 13px o 6,5% della larghezza del tachimetro, tracking 0.16em, maiuscolo, opacità 0.85): "KM/H" sotto le cifre, in bianco.
- **Label comandi** (600, 11px, tracking 0.08em, maiuscolo): etichette dei comandi touch; 13px sul GAS e sul pulsante giroscopio.
- **Caption** (500, 12px, dritto non corsivo, opacità 0.85): attribuzione OpenStreetMap.

### Named Rules
**The Cifre Ferme Rule.** Ogni numero che cambia in gara (velocità, fps, e poi tempi e contatori) usa cifre tabellari, così non balla mentre aggiorna.

**The Due Lingue Rule.** Ogni testo esiste in italiano e inglese (`src/i18n.ts`); le etichette lunghe usano lo spazio indivisibile dove una parola orfana romperebbe un comando ("FRENO A MANO").

## Layout

Schermo intero, telefono in orizzontale. L'HUD è uno strato fisso sopra la scena, non intercetta i tocchi tranne che sui comandi, e rispetta le safe area del notch: margine di almeno 12px sopra e sotto, 16px ai lati.

Mappa dello schermo:
- **In alto a sinistra:** pulsante MENU, poi fps e la via in cui si trova l'auto ("60 fps · Via Fardella"), poi l'aiuto tastiera (sparisce sugli schermi touch).
- **In alto al centro:** l'evento: tipo e giro, posizione grande ("6/6") o tempo, takedown (richiesta dell'utente: al posto del giroscopio, che ora sta nelle opzioni del menu).
- **In alto a destra:** salute in 10 tacche.
- **In basso al centro:** il tachimetro, largo tra 200 e 280px (18% della larghezza), appoggiato a 6px dal bordo.
- **Angoli bassi:** i comandi touch, a 44px dal bordo, distanziati di 14px: sterzo a sinistra, freno a mano, freno e gas a destra.
- **In basso a sinistra, sotto i comandi:** attribuzione OpenStreetMap, sempre visibile.

I comandi touch compaiono solo con puntatore grossolano (`pointer: coarse`), non per larghezza dello schermo.

### Named Rules
**The Angoli dei Pollici Rule.** Gli angoli bassi appartengono ai pollici: nessuna informazione di gara va lì, nemmeno su desktop. Unica eccezione, chiesta dall'utente e standard del genere: la **minimappa** in basso a sinistra (`#minimap`, `src/minimap.ts`), su desktop sopra l'attribuzione OSM e sui telefoni sopra i pulsanti dello sterzo, mai sotto i pollici. Cerchio con velo scuro e bordo come i comandi, strade bianche, auto come freccia del colore città con bordo bianco (la forma dice "sei qui"), N sul bordo; muso in alto, zoom che si allarga con la velocità.

**The Centro Libero Rule.** Il centro dello schermo è la strada: niente vi si posa.

## Elevation & Depth

Nessun pannello, nessuna card: la profondità è data solo dall'ombra che stacca il testo dalla scena. Il testo dell'HUD porta un'ombra doppia (stretta e scura per il bordo, larga e morbida per l'alone); l'arco del tachimetro porta un'ombra proiettata leggera. I comandi touch usano un velo quasi trasparente e un bordo chiaro invece dell'ombra.

### Shadow Vocabulary
- **Ombra testo** (`text-shadow: 0 1px 2px rgb(0 0 0 / 0.75), 0 2px 10px rgb(0 0 0 / 0.45)`): tutto il testo dell'HUD, applicata al contenitore.
- **Ombra arco** (`filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.5))`): l'SVG del tachimetro.

### Named Rules
**The Galleggia Rule.** Il testo informativo galleggia sulla scena con la sua ombra; non riceve mai un fondo o un pannello. Solo i comandi da toccare hanno un velo.

## Shapes

Due famiglie di forma. I comandi da toccare sono tondi (cerchi da 76px, 92px lo sterzo) e pillola per il giroscopio, con bordo di 2px; GAS e FRENO sono pedali (decisione dell'utente): rettangoli smussati con righe di gomma. L'informazione è dritta e corsiva: l'arco del tachimetro (semicerchio vero, raggio 80 nel viewBox 200×112, tratto di 8px, estremi piatti; la tacca città sopra ha tratto 12px) e, nella grammatica approvata, barre e segmenti inclinati di 15° come il corsivo del testo.

Le icone dei comandi sono SVG a tratto (24×24, tratto 2.4, estremi e giunti arrotondati), disegnate a 28px.

## Components

### Tachimetro (costruito)
Il protagonista. Un semicerchio vero (arco A80 80 da sinistra a destra, viewBox 200×112, proporzioni 200/112; traccia al 25% di bianco, tratto 8px) che si riempie di bianco pieno in proporzione alla velocità: fondo scala 240 km/h. Sulla punta del riempimento corre una tacca nel colore città: un secondo tracciato sullo stesso arco, tratto 12px, di cui si disegnano solo gli ultimi 3 punti su 100 (dasharray `0 (pct-3) 3 200`, aggiornato a ogni frame). Dentro, i km/h in Display (26cqi) e sotto "KM/H" in bianco all'85% (almeno 13px, 6,5cqi). Largo `clamp(200px, 18vw, 280px)`; le dimensioni interne seguono la larghezza (container query), così cifre e arco restano in proporzione su ogni schermo.

### Comandi touch (costruiti)
- **Forma:** cerchi da 76px con bordo bianco al 50% e velo notte al 14%. SINISTRA e DESTRA da 92px, icona da 34px: sono i più premuti, col pollice che non guarda (richiesta dell'utente dal telefono).
- **Pedali** (richiesta dell'utente): FRENO largo e basso (88 × 96px), GAS alto e stretto (70 × 128px); angoli di 14px in alto e 18px in basso, battistrada in gomma a righe incassato dal bordo con rilievo superiore e labbro inferiore a riposo. Su schermi compatti (`≤ 790px`) si ridimensionano insieme a sterzo e tachimetro per evitare sovrapposizioni.
- **Contenuto:** sterzo e boost con icona a tratto + etichetta maiuscola (SINISTRA, DESTRA, BOOST); pedali (FRENO, GAS) e freno a mano senza scritte né frecce (decisione dell'utente: si riconoscono dalla forma reale di pedali e leva, con `aria-label` bilingue per accessibilità).
- **GAS:** bordo nel colore città.
- **Premuto (`.down` al primo `pointerdown`, azzerato anche su `lostpointercapture`, `blur` e apertura menu):** scala 0.92 e velo bianco al 22% (gas: colore città al 45%); i pedali invece affondano in avanti (`perspective(240px) rotateX(24deg) translateY(3px) scaleY(0.95)`) con ombra interna superiore in 60ms (`ease-out`) e tornano su in 140ms con uscita morbida (`cubic-bezier(0.16, 1, 0.3, 1)`). Con `prefers-reduced-motion: reduce` la transizione dura 1ms.
- **Focus da tastiera:** anello di 3px nel colore città, a 3px dal bordo (vale per tutti i controlli, link compreso).

### Menu (costruito, ticket 25; gerarchia rifatta il 2026-12-07)
- **Quando:** all'avvio e dal pulsante MENU (pillola in alto a sinistra, 36px, 44px sui telefoni) o con Esc; il gioco è in pausa e l'HUD sparisce.
- **Gerarchia:** quattro gruppi in quest'ordine, 16px tra i gruppi e 6px dentro:
  1. testata compatta: INZAIAMO in corsivo 800 (`clamp(36px, min(7vw, 11vh), 72px)`, così sui telefoni in orizzontale non mangia l'altezza) e accanto TRAPANI con la tacca del colore città e il totale stelle;
  2. a partita in corso, RIPRENDI / RICOMINCIA / ESCI;
  3. **la scelta dell'evento**, l'azione principale: etichetta SCEGLI DOVE GUIDARE e una fila sola di schede. Se non ci stanno, la fila scorre di lato con aggancio, scrollbar sottile bianca al 40% e scheda tagliata sul bordo come invito. A 844 × 390 si vede senza scorrere la pagina;
  4. una riga di pillole (AUTO per prima, poi le opzioni) e i crediti.
- **Eventi:** schede da toccare larghe almeno 176px (raggio 14px, velo e bordo dei comandi), ciascuna con tipo (GARA TAKEDOWN, PROVA A TEMPO, GUIDA LIBERA), luogo in grande e una riga con km, rivali e giri. Il primo evento ha il fuoco all'apertura.
- **Stelle:** tre stelle per evento (simbolo SVG `#star`, inclinato di 12°): guadagnata piena nel colore città, mancante a contorno bianco al 55%, quindi si distinguono anche senza colore; `aria-label` "2 stelle su 3". 1°, 2° e 3° posto in gara, oro, argento e bronzo nelle prove. Nella testata il totale: stella piena, "STELLE **2/12**" in cifre tabellari e una riga che spiega come si guadagnano.
- **Crediti:** in fondo, Caption all'80%: OpenStreetMap (ODbL) per primo, poi TINITALY, LiDAR MASE, ESA WorldCover e Copernicus. Con il menu aperto l'HUD è nascosto, quindi l'attribuzione OSM deve stare qui.

### Opzioni (costruite)
Pillole alte 44px con velo e bordo dei comandi, in una riga sotto gli eventi:
- **AUTO: Fuat** è la prima: pallino della vernice scelta (14px, bordo bianco) + nome in 800 + freccia SVG; apre il garage;
- poi CIELO: POMERIGGIO / TRAMONTO / SERA BAGNATA (cambia a ogni tocco), QUALITÀ, AUDIO: SÌ / NO, LINGUA (si salva e la pagina si ricarica);
- COMANDI solo con puntatore fine, non sui telefoni; GIROSCOPIO: SÌ / NO (o "Permesso negato") solo sui telefoni.

A partita in corso, sopra gli eventi, RIPRENDI (bordo nel colore città), RICOMINCIA ed ESCI DALLA GARA (solo dentro un evento).

### Garage (costruito, ticket 25)
- **Forma:** una vista del menu, non una finestra. La testata e gli eventi spariscono, il velo resta solo a sinistra (86% → 0 al 62% della larghezza) e a destra c'è l'auto vera del giocatore. La camera le gira attorno piano (0,22 rad/s, ferma con movimento ridotto) partendo dai tre quarti anteriori, FOV 48, inquadratura spostata a destra con `setViewOffset`. Trascinando fuori dal pannello l'auto gira.
- **Pannello (max 400px):** frecce tonde da 44px ai lati del nome (corsivo 800, `clamp(34px, min(6vw, 10vh), 60px)`), contatore "2/4" in cifre tabellari, tipo d'auto in una riga. Poi una lista RESISTENZA / MOTORE / VERNICE:
  - **Resistenza:** "9/10" + 10 tacche inclinate come la salute, calcolata da `armor`.
  - **Motore:** il carattere del suono, in parole.
  - Nessuna statistica inventata: la fisica è la stessa per tutte.
- **Vernice:** cerchi da 30px in bersagli da 44px. Quella di serie è mezza nel suo colore e mezza scura. La scelta ha l'anello città da 3px, la spunta e il nome scritto sopra ("VERNICE Bordeaux"), quindi non dipende dal colore. Sono pulsanti con `aria-pressed` dentro un gruppo con etichetta.
- **Azioni:** SCEGLI (bordo città, ha il fuoco all'apertura) salva auto e vernice; ANNULLA o Esc riportano l'auto di prima. ← → cambiano auto. Il suggerimento in Caption sparisce sotto i 430px di altezza.
- **Caricamento:** la prima volta che si sceglie un'auto il suo GLB arriva dalla rete. Intanto una riga "Arriva in garage…" con una barretta città che scorre (ferma con movimento ridotto), e resta l'auto di prima.
- **Vernice in 3D:** `paintCar` tinge in TSL solo i pixel della carrozzeria nella texture (maschera per tinta su Fuat e Tanky, per luminosità su Porcedes e Masuki) e conserva l'ombreggiatura. Il colore va anche ai detriti degli urti.

### Comandi da tastiera (costruiti, ticket 25)
Finestra modale (`<dialog>`, serve il fuoco mentre aspetta il tasto) con lo stesso velo del menu, che sotto si nasconde. Titolo in corsivo 800, poi una riga per azione (GAS, FRENO, SINISTRA, DESTRA, FRENO A MANO, BOOST, RADDRIZZA, AUDIO) con due pillole-tasto (96–150px, cifre tabellari; "nessuno" in tondo attenuato se vuoto). Si tocca una pillola: diventa "Premi un tasto" col bordo nel colore città e una riga viva spiega "Esc annulla"; il tasto premuto va solo lì (non guida, non apre il menu) e, se era di un'altra azione, lì si libera. Sotto, la mappa fissa del gamepad in testo e le pillole FATTO (bordo città) e RIPRISTINA. L'aiuto in alto a sinistra nell'HUD si riscrive dai tasti assegnati.

### Boost e freno a mano (costruiti)
- **Boost:** pulsante tondo in basso a destra (sopra il GAS sui telefoni, da solo su desktop) con la carica come anello di 6px attorno, colore città su traccia, che parte dall'alto. A carica piena il pulsante si riempie del colore città, prende il bordo bianco e dice BOOST MAX: partito da lì spinge più forte (16 invece di 10 m/s², fino al 130% della velocità massima invece del 118%). In uso: contorno bianco staccato di 10px.
- **Freno a mano:** rettangolo smussato (`92 × 88px`, raggio 16px) con la leva di un'utilitaria anni '80 disegnata di lato sul tunnel (cuffia a soffietto, asta metallica, impugnatura nera sagomata con pulsante rettangolare in punta, fulcro a sinistra e arco tratteggiato delle tacche d'innesto); premuto la leva si alza subito da `-6°` a `-42°` in 60ms (`ease-out`), le tacche si accendono nel colore città e il pulsante non si rimpicciolisce (ritorno in 130ms).

### Salute (costruita)
In alto a destra, allineata a destra: "SALUTE 7/10" e sotto 10 tacche da 15px inclinate di 15°; accese in bianco, spente al 25% (traccia). Sotto 3/10 le tacche accese lampeggiano.

### Riga info e attribuzione (costruite)
In alto a sinistra fps (cifre tabellari, opacità 0.8) e aiuto tastiera. In basso a sinistra "© OpenStreetMap contributors" in Caption, con il link sottolineato e cliccabile: obbligo di licenza ODbL, mai nascosto.

### Componenti pianificati (NON ancora implementati)
Grammatica approvata nell'anteprima di decisione (`.impeccable/mocks/decision/standard.html`); arrivano con le loro meccaniche e vanno costruiti con i token sopra, poi ridocumentati dal codice.
- **Posizione** (in alto a sinistra): "2" grande in Display, "/6" più piccolo e attenuato.
- **Giro e tempo** (sotto la posizione): "GIRO 2/3" in bianco, tempo "1:12.48" nel colore città nel mock (da verificare per contrasto, altrimenti bianco), cifre tabellari.
- **Takedown** (in alto a destra, sotto la salute): "TAKEDOWN ×2" nel colore città nel mock (stessa verifica di contrasto).

## Do's and Don'ts

### Do:
- **Do** usare un solo accento, `citta`, su forme (tratti, bordi, anelli), e dare a ogni nuova città il suo valore di quel token senza toccare il resto.
- **Do** accompagnare ogni comando con icona + etichetta e ogni stato con numero o testo (salute: segmenti + "6/8").
- **Do** tenere la velocità in basso al centro, le informazioni di gara in alto a sinistra e a destra, gli angoli bassi ai pollici.
- **Do** dare a ogni testo dell'HUD l'ombra doppia e usare cifre tabellari per ogni numero che cambia.
- **Do** scrivere ogni testo in italiano e inglese e mostrare sempre l'attribuzione OpenStreetMap.
- **Do** misurare ogni aggiunta all'HUD su un telefono medio (fps nell'HUD).

### Don't:
- **Don't** mettere pannelli, card o fondi dietro il testo informativo; il velo è solo per i comandi da toccare.
- **Don't** introdurre un secondo colore d'accento (rosso danni, verde bonus) né affidare un'informazione solo al colore.
- **Don't** posare informazioni di gara negli angoli bassi o al centro dello schermo.
- **Don't** lasciare a schermo in gara un controllo che ha già fatto il suo lavoro (vedi il giroscopio).
- **Don't** mettere testo piccolo nel colore città (come era KM/H) se non regge il contrasto sulla scena.
- **Don't** azzerare le transizioni con movimento ridotto: 1ms, perché la logica che aspetta `transitionend` continui a funzionare.

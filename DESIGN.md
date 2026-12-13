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

### Menu (costruito, ticket 25; stile arcade «Pit Wall» ticket 54)
- **Quando:** all'avvio e dal pulsante MENU (lama inclinata in alto a sinistra, 36px, 44px sui telefoni, bordo inferiore nel colore città) o con Esc; il gioco è in pausa e l'HUD sparisce.
- **Scena viva 3D:** dietro al menu la scena 3D di Trapani resta viva e l'auto ruota lentamente al centro-destra (`menuCam`, 0,14 rad/s, ferma con `prefers-reduced-motion: reduce`, spostata con `setViewOffset` a `-17%` orizzontale e `+6%` verticale); un velo graduato solo a sinistra e in basso (`90deg` da notte 88% a 14% → 0%) garantisce il contrasto senza `backdrop-filter`. Nessun aggiornamento DOM nel loop `setAnimationLoop`.
- **Struttura «Pit Wall» (3 fasce, zero scroll a 844×390 e 1280×720):**
  1. **Barra superiore continua (`.topbar`):** fondo scuro con bordo inferiore di 3px nel colore città. A sinistra il logo `public/icons/logo.webp`, la città `TRAPANI` e il totale stelle (`★ 0/12`, cifre tabellari). A destra i tab inclinati (`.tab`, parallelogramma con `clip-path`, attivo pieno nel colore città con testo scuro): **GARE**, **GARAGE · \<auto\>** (con quadratino inclinato della vernice scelta), **OPZIONI** e **COMANDI** (solo con puntatore fine).
  2. **Palco centrale (`.menu-stage`):**
     - Nel tab **GARE**: a sinistra le azioni di pausa (`RIPRENDI`, `RICOMINCIA`, `ESCI DALLA GARA` e comandi elicottero se in volo) sopra la lista numerata `01..05` dei 4 eventi + Guida libera (lame orizzontali con barra sinistra arancione da 6px e scorrimento di 7px sulla voce selezionata). In basso a destra la **telemetria** della voce evidenziata (categoria, 2–3 KPI tabellari grandi con barra verticale arancione, miglior risultato + 3 stelle) e il pulsante primario **CORRI ►** (`RACE ►` in EN) pieno nel colore città. Un clic/tap su una riga avvia subito l'evento (1-tap su touch); hover/focus o `↑`/`↓` aggiornano la telemetria; `←`/`→` cambiano tab; `Invio` lancia.
     - Nei tab **GARAGE** e **OPZIONI**: stessa topbar e footer, contenuti nel palco centrale.
  3. **Banda inferiore (`.menu-foot`):** su desktop suggerimento tastiera (`↑ ↓ evento · ← → tab · Invio corri`, nascosto in Garage e Opzioni e su touch) + crediti completi sempre visibili (OpenStreetMap ODbL, TINITALY, LiDAR MASE, ESA WorldCover, Copernicus).
- **Suoni e transizioni:** suoni sintetizzati in Web Audio su bus Effetti (`audio.ui`: scorrimento `move`, conferma `ok`, indietro `back`), transizioni secche 80–90ms (`1ms` con `prefers-reduced-motion: reduce`).
- **Stelle:** tre stelle per evento (simbolo SVG `#star`, inclinato di 12°): guadagnata piena nel colore città, mancante a contorno bianco al 45%, quindi si distinguono anche senza colore; `aria-label` "2 stelle su 3". 1°, 2° e 3° posto in gara, oro, argento e bronzo nelle prove.

### Opzioni (costruite, tab OPZIONI)
Griglia a lame inclinate (`clip-path`, bordo inferiore bianco al 24%, arancione in hover, alte 42px) nel tab **OPZIONI**:
- CIELO (Mattina / Pomeriggio / Tramonto / Sera bagnata), CICLO DEL GIORNO (Sì/No), QUALITÀ (Auto / Basso / Medio / Alto / Ultra), FPS (60 / Max), AUDIO (Sì/No), MOTORE (100–0%), EFFETTI (100–0%), LINGUA (Italiano/English, salva e ricarica);
- GIROSCOPIO (Sì/No o "Permesso negato") solo su `pointer: coarse`; COMANDI sta in barra superiore solo su `pointer: fine`.
- Sotto la griglia, la legenda delle stelle ("Gare: 1°, 2° e 3° posto · Prove: oro, argento e bronzo").

A partita in corso, nel tab **GARE** sopra la lista eventi compaiono le lame **RIPRENDI** (piena nel colore città), **RICOMINCIA** ed **ESCI DALLA GARA** (solo dentro un evento), più **ATTERRA SULLA STRADA** e **TORNA IN CASERMA** se in volo sull'elicottero.

### Garage (costruito, ticket 25; integrato nel tab GARAGE, ticket 54)
- **Forma:** vista nel tab **GARAGE · \<auto\>** sotto la stessa barra superiore. Il velo resta solo a sinistra (90% → 0 al 64% della larghezza) e a destra c'è l'auto vera del giocatore. La camera le gira attorno piano (0,22 rad/s, ferma con movimento ridotto) partendo dai tre quarti anteriori, FOV 48, inquadratura spostata a destra con `setViewOffset`. Trascinando fuori dal pannello, dalla barra e dal footer l'auto gira.
- **Pannello (max 400px):** frecce a lama da 44px ai lati del nome (corsivo 800, `clamp(32px, min(6vw, 9.5vh), 58px)`), contatore "1/4" in cifre tabellari, tipo d'auto in una riga. Poi la scheda RESISTENZA / VELOCITÀ / SCATTO / MOTORE / VERNICE con valori numerici e 10 tacche inclinate di 15°.
- **Vernice:** cerchi da 30px in bersagli da 44px. Quella di serie è mezza nel suo colore e mezza scura. La scelta ha l'anello città da 3px, la spunta e il nome scritto sopra ("VERNICE Bordeaux"), quindi non dipende dal colore. Sono pulsanti con `aria-pressed` dentro un gruppo con etichetta.
- **Azioni:** **SCEGLI** (lama piena nel colore città, ha il fuoco all'apertura) salva auto e vernice e torna a GARE; **ANNULLA** o Esc riportano l'auto di prima. ← → cambiano auto. Il suggerimento in Caption sparisce sotto i 430px di altezza.
- **Caricamento:** la prima volta che si sceglie un'auto il suo GLB arriva dalla rete. Intanto una riga "Arriva in garage…" con una barretta città che scorre (ferma con movimento ridotto), e resta l'auto di prima.
- **Vernice in 3D:** `paintCar` tinge in TSL solo i pixel della carrozzeria nella texture (maschera per tinta su Fuat e Tanky, per luminosità su Porcedes e Masuki) e conserva l'ombreggiatura. Il colore va anche ai detriti degli urti.

### Comandi da tastiera (costruiti, ticket 25; stile Pit Wall, ticket 54)
Finestra modale (`<dialog>`, serve il fuoco mentre aspetta il tasto) con lo stesso linguaggio Pit Wall (titolo con barra sinistra arancione da 5px, lame inclinate `.opt`). Una riga per azione (GAS, FRENO, SINISTRA, DESTRA, FRENO A MANO, BOOST, RADDRIZZA, AUDIO) con due slot-tasto (96–150px, cifre tabellari; "nessuno" in tondo attenuato se vuoto). Si tocca uno slot: diventa "Premi un tasto" con fondo e bordo arancione e una riga viva spiega "Esc annulla"; il tasto premuto va solo lì (non guida, non apre il menu) e, se era di un'altra azione, lì si libera. Sotto, la mappa fissa del gamepad in testo e le lame **FATTO** (piena nel colore città) e **RIPRISTINA**. L'aiuto in alto a sinistra nell'HUD si riscrive dai tasti assegnati.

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

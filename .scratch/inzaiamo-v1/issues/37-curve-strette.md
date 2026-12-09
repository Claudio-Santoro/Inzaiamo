# Strade con curve strette

Type: task
Status: resolved

## Question

Richiesta dell'utente del 2026-12-09: le strade con curve strette sono da sistemare.

Prima di cambiare qualcosa bisogna capire quale difetto si vede, perché "da sistemare" può voler dire:
- **geometria**: nastro d'asfalto che si accavalla o si pizzica sul lato interno; marciapiedi e cordoli a cuneo;
  lampioni o alberi sulla carreggiata; linee della segnaletica che si incrociano. Il codice è in `city.ts`,
  `streets.ts`, `roadnet.ts` e, in salita, `hillroads.ts`;
- **guida**: l'auto non ci passa, sbatte sul cordolo interno, o la camera entra nei muri.

Cosa fare:
1. trovare in automatico i tratti con raggio sotto ~15 m (in città e sui tornanti della SP31) ed elencarli con
   coordinate;
2. fare uno scatto per ognuno con la pagina d'inquadrature;
3. mostrare all'utente i 3-4 casi peggiori e chiedergli se sono quelli che intendeva;
4. correggere la causa comune, cioè l'offset dei bordi sul lato interno, non i punti uno per uno.

Fatto quando:
- gli scatti prima/dopo di tutti i tratti elencati sono puliti;
- i difetti della rete (`rete.page.ts`, oggi 2346) non aumentano;
- il determinismo è identico (`npm run determinismo`);
- `npm test` è verde.

## Comments

### 2026-12-09: ricerca dei tratti stretti

`node tmp-vista/t37-curve.mjs <out.json>` costruisce la città in node e misura su ogni linea della rete
(`debug.net.lines`) l'angolo di svolta e il raggio locale a ogni vertice. Sono **343 vertici** con svolta ≥ 25° e raggio
sotto metà carreggiata + marciapiede + 2 m: 131 in salita (35 sulla **SP3 Ericina**, poi Via Egadi, Via Ravenna e Via
Gela) e 212 in piano (soprattutto angoli a 90° di strade OSM senza nome).

Scatti dall'alto (`node tmp-vista/t37-shot.mjs tmp-vista/t37/prima`, 8 punti):
- **tornanti della SP3** (`sp3-a` 5558,-1653; `sp3-b` 4030,-1035; `sp3-c` 3741,-914): sulla linea della strada il
  raggio è 2–4 m con una carreggiata di 8 m. La corsia interna si chiude in un punto: la mezzeria fa una V, i triangoli
  dell'asfalto si aprono a ventaglio scuro e tra le due rampe del tornante resta un cuneo di terreno. Il difetto si vede
  bene. La levigatura di `roadnet.ts` apre le curve fino a `rMin = hw + 1,5` ma con `maxDrift = 2 m`, che sui tornanti
  non basta;
- **angoli a 90° in piano** (`rizzo`, `nassiriya`, `storto`, `desantis`): la carreggiata si restringe un po' sullo
  spigolo (normale bisettrice senza correzione dello spigolo), ma il difetto è poco visibile.

### 2026-12-09: precisazione dell'utente e causa vera

L'utente non chiede di allargare le curve: nelle curve in salita ci sono **vuoti sotto la strada** e **triangoli che si
alzano sulla carreggiata e la bloccano** (4 foto dal telefono, cronoscalata porte 14–16 della SP3 Ericina).

Riprodotto con scatti da pilota (`node tmp-vista/t37-pilota.mjs tmp-vista/t37/pilota`, 6 tornanti fra le porte 13
e 18): nel tornante doppio 4007–4030,-1036 l'asfalto fa una falda scura sospesa con un gradino che attraversa la
corsia, come nelle foto.

**Causa** (misurata, non è il bordo interno ripiegato, la prima ipotesi):
- il raggio della linea al centro è ~4,5–6,5 m, quindi la carreggiata non si ripiega. Ho provato a trasformare i
  tornanti in piani, come gli incroci: i difetti sono rimasti identici (2346), e la prova è stata tolta;
- le **rampe dei tornanti corrono parallele troppo vicine**. Nel tornante doppio 4007–4030, tre tratti della SP3 stanno
  a 7–9 m l'uno dall'altro (minimo 6,9 m), con 2–3 m di dislivello. La SP3 nel gioco è larga 8 m più 1,2 m di banchina
  per lato, quindi le rampe si sovrappongono in pianta a quote diverse. Il bordo di quella sopra resta sospeso sopra
  quella sotto, con gradini e asfalto coperto. La verifica della rete lo vede: `sospeso1` fino a 5,6 m, `gradino` 1 m e
  `interrotta` in tutti i tornanti fotografati;
- metri di SP3 accanto a un'altra rampa a quota diversa, dentro carreggiata + banchine: 208 m a 8 m di larghezza,
  135 m a 7 m, 111 m a 6,5 m, 96 m a 6 m. Via Egadi: 46 m. La SP31 è pulita (rampe a 17 m o più).

### 2026-12-09: muri di sostegno e SP3 a 6,5 m (scelta dell'utente: "muri + SP3 a 6,5 m"; poi "sistema tutti i tornanti a cui serve il muro di pietra")

**Codice:**
- `roadnet.ts` `roadWidth`: SP3 Ericina 8 → **6,5 m** (quella vera è larga ~6 m);
- `roadnet.ts` `embankments`: se una scarpata non ha spazio, perché c'è un'altra strada subito accanto a un'altra quota
  o perché le sezioni vicine si incrociano subito sul lato interno di un tornante, non viene più scartata (restava il
  vuoto sotto il bordo). Diventa un **muro di sostegno** verticale fino alla quota dell'altra strada o del terreno, color
  pietra (`C_WALL #8f877a`) dove è più ripida di 2:1. Vale per tutte le strade della rete, non solo per la SP3;
- `streets.ts` `sideTest`: l'altra rampa dello stesso tornante (oltre 8 m lungo la strada e a più di 0,5 m di quota)
  ora conta come ostacolo per il lato. Prima la si ignorava fino a 25 m, e le banchine interne delle due rampe si
  sovrapponevano sospese l'una sull'altra (4802,-1440: 3,75 m). Al loro posto c'è il muro;
- `public/data/salita.bin` rigenerato (`npm run salita`), `REF` del determinismo in `prova.html`.

**Provate e scartate** (misurate):
- tornanti come altipiani: nessun effetto;
- muro solo verso il basso: 56 difetti gravi in carreggiata contro 39;
- bordo interno fuso con le quote proprie: più gradini;
- niente banchina sul bordo fuso: peggio.

**Misure** (verifica della rete su tutta la città):

| | prima | dopo |
|---|---|---|
| difetti totali | 2346 | 1847 |
| entro 20 m da un tornante in salita: somma degli scarti | 352 m | 180 m |
| entro 20 m da un tornante: oltre 1 m | 121 | 53 |
| entro 20 m da un tornante: oltre 2 m | 48 | 17 |
| gravi in carreggiata (`sospeso1`, `scarpata1`, `gradino` > 0,5 m), su tutta la città | 115 | 47 |

- scatti prima/dopo in `tmp-vista/t37/pilota` e `tmp-vista/t37/dopo` (vista da pilota e dall'alto);
- `npm test` 5/5;
- determinismo identico al bit su Chromium, Firefox e WebKit (`ce79881d464b07dc`);
- fps sul telefono: da provare.

**Restano:**
- 17 difetti oltre 2 m vicino ai tornanti, soprattutto nel borgo di Erice (5142,-1912) e su Via Sant'Anna
  (2636,-451);
- dove c'è il muro mancano banchina e riga di bordo;
- sul lato interno, al vertice del tornante, l'asfalto si chiude ancora in un ventaglio.

### 2026-12-09: secondo giro ("sistema cosa non va ancora")

- **Riga di bordo lungo i muri**: in salita, un lato bloccato da un'altra strada o dall'altra rampa è un tipo a sé
  (`kind 4`, `streets.ts`). Non ha banchina (lo spazio non c'è: rampe a 7 m, strada larga 6,5), ma ha la riga bianca
  di bordo; la scarpata parte dal bordo dell'asfalto.
- **Fascia scura nella punta dei tornanti**: erano triangoli d'asfalto al 105–136% di pendenza (4795,-1437). Il bordo
  interno, costruito lungo le normali bisettrici, si riduce a meno di un metro, mentre il centro saliva di 1,6 m. In
  `roadnet.ts` il limite di pendenza (18%) ora vale sul bordo più corto: `kin` = lunghezza del bordo d'asfalto più
  corto rispetto al centro, per tratto. La punta viene quasi in piano e la salita passa sulle rampe, come nei
  tornanti veri. A 4795 il triangolo peggiore è al 29%. Sulla SP3 non ci sono più tornanti con asfalto oltre il 60%;
  prima erano 19 su 35 spigoli.
- **Provati e scartati**:
  - 40 passate di apertura dei tornanti: più spigoli, da 119 a 132;
  - bordo interno ristretto allo 0,9 del raggio locale: nessun effetto.
- **Misure**:
  - difetti totali 1801 (all'inizio del ticket 2346);
  - `gradino` 191 → 169, `interrotta` 59 → 40;
  - difetti gravi in carreggiata: 45;
  - vicino ai tornanti, somma degli scarti 178 m;
  - `npm test` 5/5;
  - determinismo identico al bit sui 3 browser (`115f3d3df34b33be`, `REF` aggiornato);
  - `salita.bin` rigenerato;
  - scatti in `tmp-vista/t37/apice3` e `tmp-vista/t37/finale`.
- **Restano** (non sono tornanti): i difetti oltre 2 m di Erice (5142,-1912; 5400,-2099) e Casa Santa (Via
  Sant'Anna 2636,-452; Via Emily Dickinson 4512,11). Sono bocche d'incrocio inclinate su strade ripide (pendenza
  trasversale 28–38%, triangoli degeneri) e scarpate tra vie parallele a quote diverse nel borgo. Da fare in un ticket
  a parte sugli incroci ripidi dell'abitato.

## Answer

Le "curve strette" erano i tornanti in salita (SP3 Ericina, cronoscalata porte 13–17), con vuoti sotto la strada e
falde d'asfalto in corsia. Il tracciato non è cambiato.
- **SP3 a 6,5 m**: le rampe parallele, a 7–9 m l'una dall'altra, si sovrapponevano a quote diverse.
- **Muri di sostegno** in pietra dove la scarpata non ci sta.
- **Lati**: l'altra rampa dello stesso tornante conta come ostacolo; lì niente banchina, ma la riga di bordo.
- **Pendenza**: il limite vale sul bordo interno, quindi la punta dei tornanti è quasi in piano.

Risultati:
- difetti della rete da 2346 a 1801;
- sulla SP3 nessun tornante con asfalto oltre il 60%;
- determinismo identico al bit sui 3 browser;
- commit `4bb9156`, pubblicato; l'utente ha approvato il 2026-12-09.

Restano gli incroci ripidi dell'abitato di Erice e Casa Santa, da fare in un ticket a parte.

# Inzaiamo: l'attacco della salita a Erice deve essere perfetto

Rispondi in italiano. Leggi prima CLAUDE.md, PRODUCT.md e DESIGN.md.

## Problema (segnalato dall'utente, con due schermate)
All'inizio della salita, tra Casa Santa e l'imbocco della SP31 (circa x 2400…3000, z -600…-1300, quote 20-120 m), ci
sono ancora molti difetti:
- strade che non portano da nessuna parte e finiscono di colpo;
- strade e marciapiedi staccati dal terreno: lastre sottili sospese, con i lampioni sopra;
- pezzi di cordolo e marciapiede a cunei, a quote sbagliate, attorno agli incroci;
- due carreggiate affiancate a quote diverse.
Schermate:
- /mnt/c/Users/user/OneDrive/Immagini/Catture di schermata/Screenshot 2026-12-03 120522.png
- /mnt/c/Users/user/OneDrive/Immagini/Catture di schermata/Screenshot 2026-12-03 120617.png
Guardale per prime. Ritrova i punti esatti (minimappa e SP31 come riferimento) e riproducili con la pagina
d'inquadrature. L'utente vuole che sia tutto perfetto, senza errori del genere in nessun punto: non solo dove ha
fotografato.

## Stato attuale (commit 46ba610)
Le strade sono di tre tipi, decisi in `src/hillroads.ts` (`kind`):
- **'flat'**: le strade di Trapani in piano. Nastro a quota 0,03 m in `city.ts`, suolo piatto (poligono della
  terraferma a quota 0).
- **'bench'**: le strade in salita dentro l'abitato (Casa Santa, Erice). Nastro sul profilo, marciapiedi e lampioni da
  `streets.ts` sollevati con `level()`, terreno a ripiano (`terrain.ts`, `forced`/`bestT`).
- **'band'**: le strade in salita fuori dall'abitato. Sezione completa (carreggiata, banchina, scarpata, raccordo) e
  terreno abbassato sotto (regola delle 4 celle, `cap`).
Inoltre:
- `level(x, z)` restituisce prima la superficie 'band' (`bandY`, il massimo se più sezioni si sovrappongono), poi il
  campione 'bench' più vicino, poi il terreno.
- Gli incroci (gusci convessi delle bocche) e i marciapiedi di `streets.ts` sono costruiti piatti e poi sollevati
  vertice per vertice con `level()`.
- La quota di gioco è max(0, rilievo − 25 m). Dove il rilievo naturale passa i 25 m il terreno sale sopra il suolo
  piatto, e lì convivono i tre tipi.

## Cause probabili (verificale con misure prima di cambiare)
- Al confine tra i tipi le regole si contraddicono:
  - lo scavo sotto una 'band' (`cap`) abbassa il terreno anche sotto una 'bench' vicina, che resta sospesa;
  - il ripiano di una 'bench' non può più salire per via di `cap`;
  - una 'flat' resta a 0,03 m mentre il terreno attorno sale o scende.
- `level()` preferisce `bandY`. Marciapiedi, cordoli e lampioni di una 'bench' che cadono sul raccordo o sulla
  scarpata di una 'band' prendono la quota di quella: da qui i cunei.
- Gli incroci tra tipi diversi non hanno una quota comune né una geometria propria: le bocche arrivano a quote diverse.
- Le "strade che non portano da nessuna parte" possono venire da più fonti:
  - sezioni scartate perché dentro la carreggiata di un'altra strada (`inside`);
  - strade 'flat' troncate dal terreno;
  - stradine OSM larghe 7 m senza via d'uscita;
  - pezzi rimasti scollegati.
  Distingui i vicoli ciechi veri di OSM da quelli creati dal codice.

## Cosa voglio
1. **Un solo sistema per tutte le strade**, in piano e in salita, al posto di tre regole che litigano al confine:
   - ogni strada ha il suo profilo 3D (in piano vale 0);
   - gli incroci hanno una quota comune e una geometria 3D propria, raccordata alle strade che arrivano;
   - marciapiedi, cordoli, arredo e segnaletica seguono la sezione della loro strada, non `level()`;
   - il terreno si adatta a tutte le strade con una regola sola: mai sopra una strada, mai un vuoto sotto, raccordo a
     filo;
   - grafica e fisica coincidono.
   Se serve, la geometria della città va precalcolata in fase di build (script node che scrive binari in
   `public/data/`). `buildCity` oggi impiega già circa 4 s su desktop: è la strada giusta anche per l'avvio sul
   telefono, ma chiedimelo prima di cambiare il peso dei dati in modo importante.
2. **Nessuna strada che finisce nel nulla**, salvo i vicoli ciechi veri di OSM.
3. **Una verifica automatica su tutta la rete**, non a campione: uno script che segnala ogni difetto con le sue
   coordinate, e che deve arrivare a zero. Almeno:
   - **vertici sospesi:** ogni vertice di strade, incroci, marciapiedi e cordoli ha il terreno, la sezione o il suolo
     sotto entro 0,3 m (raggio verso il basso sulle stesse superfici della fisica);
   - **terreno sopra le strade:** terreno sopra una carreggiata o un marciapiede (> 5 cm) = 0;
   - **gradini agli incroci:** dislivello tra le bocche di un incrocio e tra strada e incrocio < 5 cm;
   - **cordoli:** sempre 15 cm sopra la loro carreggiata;
   - **lampioni e alberi:** la base tocca la superficie;
   - **collegamenti:** il grafo stradale costruito ha gli stessi collegamenti e vicoli ciechi di OSM.

## Criteri di accettazione
- La verifica su tutta la rete dà zero difetti.
- Inquadrature automatiche a ogni incrocio della fascia di transizione (rilievo naturale tra 15 e 150 m) e ogni 150 m
  lungo tutte le strade in salita. Guardale tutte e mandami un foglio riassuntivo. Rifai anche le due schermate
  dell'utente dallo stesso punto, prima e dopo.
- Sulle due schermate dell'utente non deve restare nessuno dei difetti descritti.
- Un pilota automatico percorre l'intera SP31 da Trapani a Erice, e un altro le strade di Casa Santa, senza urti
  anomali.
- Il test delle uscite di strada resta verde. Aggiungi un test Playwright con la verifica della rete.
- Prestazioni mobile-first:
  - triangoli e draw call non peggiori di oggi (circa 250k e circa 160 in salita);
  - Jolt mai oltre l'80% dell'heap;
  - avvio non più lento di oggi; meglio se più veloce, con il precalcolo.
- `npm test` verde. `node scripts/determinismo.mjs chromium firefox webkit` identico al bit, con REF aggiornato
  in `prova.html`.

## Cose già imparate (non ripeterle)
- Jolt `wasm-compat` ha un heap fisso di 128 MB. Una mesh di collisione troppo grande (circa 440k triangoli) fallisce,
  e il kit la scarta in silenzio (`pumpMeshQueue` intercetta l'errore). Dividi in pezzi da al massimo 60k triangoli.
- La griglia del terreno è lineare tra nodi distanti 10 m. Una superficie concava (scavo) la buca anche se i nodi
  stanno sotto: un nodo scende sotto il minimo della superficie in tutte le celle che tocca.
- La triangolazione della mesh deve essere quella di Jolt: diagonale (i, j)-(i+1, j+1).
- Una way OSM spezzata in più pezzi crea giunzioni finte. `fetch-osm.mjs` ora li unisce.
- La camera non deve scendere sotto la superficie, e il terreno non proietta ombre (la griglia scavata le farebbe
  a dente di sega).
- Strumenti in `tmp-vista/` (non nel repo):
  - `shot.mjs` con `c=x,z,heading,dist,y,lookY`, oppure `CAM=…` e `FAR=…` per le viste libere;
  - `NT=1` per nascondere il terreno;
  - `prof.html`, `offroad.html`, `climb.html`, `col.html`, `heap.html`, `near2.html`.

## Vincoli
- CLAUDE.md, tra cui:
  - il kit `src/physics/` non si tocca;
  - passo fisso deterministico;
  - TUNE/ASSIST invariati;
  - niente marciapiedi né auto in sosta sulle provinciali che salgono;
  - carreggiate di almeno 7 m;
  - attribuzioni OSM e TINITALY visibili;
  - testi IT+EN.
- Lavora per passi verificabili. Commit a ogni passo riuscito, con
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Niente push né deploy.

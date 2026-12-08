# IA avversaria e traffico civile

Type: prototype
Status: resolved

## Question

Come guidano i rivali e il traffico nella v1, in modo che le gare a takedown siano vere sfide e restino
deterministiche (base del netcode, ticket 07) e leggere sul telefono medio.

Oggi:
- **Rivali** (`src/race.ts`): 5 corpi su binario lungo il percorso con passo fisso (`PACE` 31,5–37 m/s), rallentano prima
  delle curve, elastico sul distacco; solo quando il giocatore li urta forte passano alla fisica (takedown).
  Non attaccano mai il giocatore e non si urtano tra loro.
- **Traffico** (`src/traffic.ts`): 14 auto su binario nella corsia di destra dei viali larghi ≥ 9 m, 11–15 m/s,
  alla fisica solo dopo un urto; rinascono vicino al giocatore. Niente incroci, precedenze o semafori.
- Esiste già un pilota automatico che porta un'auto vera (`car.ts`) al 100% su SP31 e Casa Santa
  (`tmp-vista/auto2.html`, `auto2.mjs`): può fare da base.

Da decidere e provare:
- rivali come **veicoli Jolt veri** (`car.ts` + pilota) o binario migliorato? Misurare il costo CPU di 5 veicoli
  `WheeledVehicle` sul telefono rispetto ai corpi su binario;
- comportamento in gara: sorpassi, linee diverse, rivali che cercano il takedown sul giocatore (spinte di lato,
  speronate), reazione al boost, rinascita dopo un takedown;
- elastico: quanto e come, senza che si veda;
- traffico: densità per preset grafico, incroci con precedenza, senso unico rispettato, frenata davanti a un ostacolo,
  traffico in salita sulla SP31 (dipende dal ticket 30);
- determinismo: tutte le decisioni nel passo fisso con generatore fisso (`npm run determinismo`).

Attenzione:
- la guida del giocatore non cambia (`TUNE`/`ASSIST` tarati nel ticket 01);
- ogni oggetto Jolt temporaneo va distrutto.

Fatto quando: un prototipo di gara sul Lungomare con 5 rivali che si sorpassano e provano almeno un takedown sul
giocatore; fps misurati sul telefono medio con rivali e traffico; determinismo identico tra Chromium, Firefox e WebKit;
`npm test` verde; scelta scritta qui sotto.

## Comments

### Prototipo (8 dicembre 2026)

**Scelta: rivali come auto Jolt vere**, le stesse del giocatore (`createCar`: stessa fisica, stessi `TUNE`/`ASSIST`),
guidate da un pilota in `src/race.ts`. Il binario non poteva fare contatti veri né takedown cercati.

- Costo della fisica (banco `tmp-vista/rivali.html`, PC, Lungomare): passo 0,14 ms senza rivali, 0,27 ms con 5 rivali su
  binario, 0,62 ms con 5 auto vere; in gara col traffico 0,76–0,85 ms. Sul telefono, 4–6 volte più lento, sono circa
  2–4 ms per fotogramma: **da misurare sul telefono** (fps nell'HUD durante la gara).
- Grafica invariata: i rivali restano un'`InstancedMesh` leggera (una chiamata di disegno) con la posa dell'auto vera.
- Fuori gara i rivali sono fuori dalla fisica (`car.active(false)`: corpo, vincolo e step listener tolti; il vincolo
  ha un riferimento in più, se no Jolt lo libera e al rientro `GetSuspensionLength` legge memoria liberata).
- Pilota: profilo di velocità del giro (curve a √(a·R), frenata a 8 m/s², tornanti oltre 70° in 24 m a 20 km/h),
  inseguimento puro di un punto avanti sulla sua corsia, sterzo tradotto con gli angoli di `ASSIST`.
- Corsie: i rivali stanno nella metà destra della strada; vanno a sinistra solo per sorpassare, se la corsia di
  arrivo è libera, e rientrano se arriva qualcuno contromano (avvistato prima quanto più si avvicina veloce).
  Nelle curve lente (sotto 58 km/h nei 40 m davanti) in fila al centro, senza sorpassi. Di fianco non si stringono su
  nessuno; se due sono appaiati cede quello dietro.
- Contro il giocatore (3 rivali su 5): spinta di lato quando sono affiancati, speronata da dietro, e il primo rivale
  davanti gli chiude la corsia quando usa il boost. Un rivale cerca il contatto di nuovo dopo 6–10 s.
- Takedown dei rivali: le stesse regole di danno del giocatore (`car.ts`): urto forte di lato o da dietro dal
  giocatore, o a muro appena toccato da lui. Il rivale rinasce 60 m dietro al giocatore dopo 2 s.
- Elastico: ±12% sul passo a seconda del distacco dal giocatore.
- Il traffico è visto dai rivali (`traffic.moving()`, posizione e velocità); nelle prove a tempo (anello Fardella,
  salita di Erice) il traffico non c'è: le auto stanno sotto terra e rinascono a prova finita (richiesta dell'utente).
- Determinismo: la prova (`tests/determinismo.page.ts`) ora parte dal portale del Lungomare con i 5 rivali in gara e
  il traffico, e confronta anche le loro posizioni: identica al bit su Chromium, Firefox e WebKit (`6ff5c219d8c4368e`).
- Banco della gara: `tmp-vista/gara.html` (`node tmp-vista/gara.mjs "v=30&boost"`), il giocatore guidato da un pilota.
  Ultimo giro di prova sul Lungomare con traffico: il giocatore tra 4° e 6°, rivali a 0–150 m, 7 contatti cercati,
  1 takedown, salute dei rivali 85–100 a fine gara.

Misura sul telefono dell'utente (8 dicembre 2026, video di 3 min della gara del Lungomare, 2 giri, rivali e traffico):
52–77 fps e 8–10 ms di CPU per fotogramma per tutta la gara; solo al via 35 fps (29 ms). Il giocatore ha vinto (1° per
gran parte della gara), salute da 10/10 a 4/10 per i contatti coi rivali.

Restano:
- nel tornante del Lungomare (−95,−635) i rivali arrivano in gruppo e si toccano piano;
- traffico: incroci con precedenza, densità per preset: spostati nel [ticket 34](34-traffico-incroci-densita.md).

### Difficoltà (8 dicembre 2026)

Sul telefono l'utente vinceva da primo quasi tutta la gara: i rivali andavano a 130–144 km/h. Ora:
- velocità massima 155–170 km/h (`SKILL`: 43–47 m/s) e aderenza in curva 10,5–12 m/s² (prima 9,5–11);
- elastico: chi è dietro al giocatore passa, entro 150 m di distacco, a un profilo con 50 km/h in più sui rettilinei e le
  stesse curve (`CATCH`); chi è davanti rallenta al massimo dell'8% a 200 m;
- un rivale perso oltre 400 m dietro, fuori vista, torna in gara 80 m dietro al giocatore.

Un rivale libero fa il giro del Lungomare in circa 82–89 s; l'utente nel video in circa 90 s. Banco con giocatore a 40 m/s
e boost: rivali davanti di 0–200 m quasi tutta la gara, il giocatore 5°. Impronta di determinismo `42c07a21a8e8576f`
(identica sui tre motori), `npm test` 5/5. Da riprovare sul telefono per il feeling.

# 29 · Audio: sintesi o campioni, formato, mix e ciclo di vita su mobile

Ricerca per il ticket wayfinder `.scratch/inzaiamo-v1/issues/29-audio.md` (dicembre 2026).
Domanda: con quale suono esce la v1 (sintesi Web Audio di oggi o campioni registrati), e come si mixa sul telefono.
Ogni affermazione esterna rimanda a [Fonti](#fonti) con [n]. Le pagine sono state lette nella versione pubblicata a
dicembre 2026. Le tracklist Sonniss le ho scaricate in CSV e analizzate in locale. I pesi sono **stime** (bitrate × durata):
vanno rimisurati sui file veri. **[non verificato]** segna quello che non ho potuto confermare sulla fonte primaria.

## In breve: raccomandazione

| Tema | Scelta proposta |
|---|---|
| **Sintesi o campioni** | **Ibrido, in due passi.** (1) Prima i campioni per **crash/lamiera e derapata**: sono one-shot e loop semplici, quindi danno più realismo per meno lavoro. (2) Il **motore** passa ai campioni solo se vince il confronto d'ascolto chiesto dal ticket. La sintesi di oggi resta come **ripiego a 0 KB**: suona dal primo tocco mentre i file si caricano, e copre i suoni di interfaccia, i pali e il boost. |
| **Fonte dei campioni** | Sonniss GDC: uso commerciale e nessuna attribuzione [2]. Però i bundle contengono **solo 1–4 file per libreria** (contati nelle tracklist), quindi nessun set completo di giri di un solo motore. Per il motore servono una **rampa di giri** o un loop CC0 (vedi §2.4), da affettare in grani (§5). |
| **Formato** | **Opus in WebM** (`.webm`) come primario e **AAC-LC in `.m4a`** come ripiego. Si sceglie con una prova di `decodeAudioData`, non con `canPlayType` (§3). Effetti mono a 48–64 kbit/s; ambienti/musica stereo a 64–96 kbit/s [19][20]. |
| **Peso** | Tutto fuori dagli 800 KB dell'avvio (ticket 09): si carica dopo il primo frame, con file con hash in cache del service worker. Stima per la v1: ~0,5–0,8 MB compressi. Il tier HD (ticket 27) tiene i master WAV in `assets/master/`. |
| **Mix** | Bus separati (motore, effetti, rivali/traffico, interfaccia, musica) → compressore finale (c'è già). Ducking del motore su crash e rallentatore con `setTargetAtTime` [23]. Rivali con `PannerNode` `equalpower` o `StereoPannerNode`, mai HRTF sull'altoparlante [23]. Al massimo 2–3 rivali udibili. |
| **Ciclo di vita** | Sblocco su un evento che **dà davvero l'attivazione**: `pointerup`/`touchend`/`click`/`keydown`, non `pointerdown` da touch [25]. `suspend()` su `onAppPause`, `resume()` quando la pagina torna visibile e al tocco successivo. Va gestito anche lo stato `interrupted` [23][31]. Su iOS si lascia `audioSession` su `ambient`: rispetta l'interruttore silenzioso e non ferma la musica dell'utente [27][29][30]. |
| **Opzioni (ticket 25)** | Volumi **Generale / Motore / Effetti** (più **Musica** solo se la si spedisce), IT + EN, salvati con `storage`. |
| **Musica** | **Nessuna musica in gara nella v1.** Motore e città fanno da colonna sonora, e un brano da 2 min a 96 kbit/s pesa ~1,4 MB. Se serve nel menu: un breve loop **CC0** (Kenney, OpenGameArt filtrato CC0) o un brano su commissione con cessione dei diritti scritta. Pixabay e Incompetech sono sconsigliati (§6). |

## 1. Sonniss "GameAudioGDC"

### 1.1 Licenza (testo ufficiale)
- **Versione in vigore**: "Version 2.0 · Effective 27 August 2026". Vale la versione pubblicata **il giorno del download**,
  e le versioni nuove non sono retroattive [2][3]. Versioni precedenti: 1.0 originale (fino al 28/01/2024) e 1.0 emendata
  (28/01/2024 – 27/08/2026) [3]. **Conviene salvare in `assets/master/` la data del download e una copia della licenza.**
- **Uso commerciale, nessuna attribuzione**: la clausola (b) permette uso e modifica "for personal and commercial projects
  without attribution" [2][3]. La pagina dei bundle dice: "No attribution is required and you can use them on an unlimited
  number of projects" [1].
- **Dentro un gioco**: la clausola (c) permette l'esecuzione pubblica "as long as they are synchronized within the Licensee's
  project" ed elenca giochi e app. I progetti finiti "may be shared, published and sold in the normal way" [2].
  La FAQ dice che si possono "sell them as part of your finished game, film, app" [1].
- **Ridistribuzione**: vietato "distribute, publish, sub-license or otherwise supply the sound effects as sound effects"
  senza permesso scritto. Il divieto vale anche per le versioni modificate o ri-progettate e per pacchetti di asset,
  template e SDK [2]. La FAQ conferma: "Not as sound effects. That covers the original files and any edited or re-designed versions" [1].
- **Consegna web**: la licenza **non parla esplicitamente** di giochi web, dove il browser scarica i singoli file.
  L'appiglio più vicino è la clausola (c): l'esecuzione pubblica non si estende a "supplying the sound effects themselves,
  whether as files or as the output of a device or service" [2].
  **Interpretazione (non verificata con Sonniss)**: un `.webm` mixato, servito solo come risorsa del gioco e non elencato
  come pacchetto scaricabile, rientra nel "progetto finito". Non si possono però escludere letture più strette, perché
  il file resta tecnicamente scaricabile. Vale lo stesso per l'APK, che è un archivio apribile.
  **Azione: chiedere conferma scritta a Sonniss prima di spedire.** La licenza prevede il "prior written permission".
- **Addestramento IA**: vietato in modo espresso, anche per IA che generano effetti "or works in a similar style" [2].
  Vale dal testo 1.0 emendato del 2024 in poi [3], e la pagina dei bundle lo ripete [1].
  Per noi significa: niente file Sonniss in strumenti generativi, né per fare fine-tuning né come esempi.
- **Squadra**: si possono condividere i file con chi lavora ai progetti del licenziatario [2].
- Né la licenza né la FAQ chiedono protezioni (DRM o cifratura) dei file nel gioco [2].

### 1.2 Bundle esistenti
GDC 2015 (9,0 GB), 2016 (12,9 GB), 2017 (19,2 GB), 2018 (29,3 GB), 2019 (26,2 GB), 2020 (48,2 GB),
2021–2023 in un unico bundle (38,7 GB), 2024 (23,5 GB). **Non c'è un bundle 2025** [1]. GDC 2026: 7,47 GB, 347+ file,
sulla pagina `gdc.sonniss.com`, con la stessa licenza [4].

### 1.3 Suoni di auto nelle tracklist ufficiali
Ho analizzato le tracklist collegate dalla pagina [1][4][5] (CSV di Google Sheets). Fatto chiave: **ogni libreria
contribuisce da 1 a 4 file** (è il massimo in tutte le annate). Quindi i bundle sono "assaggi" delle librerie commerciali,
non set completi.

| Bundle | Librerie utili (fornitore) | Cosa c'è |
|---|---|---|
| 2016 | Corvette C7, Megane RS Sport car (Chupapsound); auto Pole Position con file "steady rpms" | passaggi in derapata ("turn and drift ext", "pass by mrs drift"), onboard a giri costanti |
| 2017 | **Car Debris, Impacts & Crashes** (Pole Position); Audi A4 Allroad 2.0 TFSI, Renault Kangoo 1.6 16V (SoundHolder) | crash e detriti; **rampe di giri** mono ("engine different rpm ramps", "rpm ramp long") |
| 2018 | **Skids & Screeches Tarmac** (Pole Position); Toyota Chaser (FLYSOUND); BMW 420D (SoundHolder) | derapate su asfalto (anche bagnato), "various skid maneuvers", rampe di giri |
| 2019 | Race Cars, Motorsports 1, Vehicles Car Sound Effects 1 (Airborne Sound); BMW E46 (Andrew Vailcross) | passaggi da gara, "Peel Out, Fish Tail", loop di minimo |
| 2020 | **Game Audio Engines**, Dacia Sandero II 1.0 SCe, Lexus LFA (SoundHolder); **Car Destruction** (Pole Position); BMW 520i (FLYSOUND) | **loop a giri fissi** ("4k rpm loop", "1k RPM loop"), urti di telaio, sgommate |
| 2024 | Vehicle Essentials (Sonic Bat), Race Track Passes – Japanese Cars (SoundHolder), Pole Position (rally, endurance) | "Idle 2000RPM 3000RPM 4000RPM", passaggi in pista |
| 2026 | Cars – Mad Mustang Mercury (SoundBits), Car Foley Vol. 1 (344 Audio) | "Tire Skids on Gravel", foley abitacolo |

Note:
- La tracklist collegata per il 2024 è la stessa del bundle 2021–2023 e ha per titolo "GAME AUDIO BUNDLE 2023" [1][5].
  **Non è chiaro** quali file siano solo del 2024. La tracklist del 2015 è un PDF che **non ho analizzato**.
- Per un solo motore ci sono al massimo 3–4 file (per esempio Dacia: loop a 1k e 4k giri). **Non basta** per il crossfade
  classico a 6–10 loop. Bastano invece le **rampe di giri continue** (Audi, Renault, BMW) per il metodo a grani del §5.
- I nomi dei file contengono marchi reali (BMW, Ferrari…). Il suono non è un marchio, ma nel gioco i nomi restano
  quelli nostri (Fuat, Porcedes…).

## 2. Fonti CC0 alternative

### 2.1 Freesound
- Ogni suono ha la propria licenza: CC0, CC BY, CC BY-NC (più il vecchio Sampling+). Con CC0 "you can do pretty much
  what you want", con BY serve il credito, con BY-NC "you can't earn any money" [6].
- La ricerca ha un filtro per licenza. L'URL `f=license:"Creative Commons 0"` funziona (l'ho provato) [6].
- Freesound **non garantisce** che chi carica un suono ne possieda i diritti: chiede di non caricare materiale protetto
  e di segnalarlo con "Flag it!" [6]. Bisogna quindi controllare **la descrizione di ogni file**. Ne ho scartato uno
  perché era la digitalizzazione di effetti hollywoodiani anni '30–'60 caricati come CC0 (vedi §2.4), e un altro perché
  derivava da un suono di terzi.

### 2.2 Kenney
- Asset "public domain licensed (CC0)", "even in commercial projects", "Attribution is not required" [8].
- Pacchetti audio: Impact Sounds (CC0, 130 asset), Interface Sounds, UI Audio, Music Jingles, Sci-fi Sounds, Digital Audio
  e altri. **Nessun pacchetto di veicoli o di gara** [8].

### 2.3 OpenGameArt
- Per CC0 la FAQ dice: "may be copied, modified, distributed, performed or otherwise used in anyway without asking,
  crediting or notifying" e "commercial use is ok" [9].
- Per il PD/CC0 caricato da terzi: "We make an effort to verify that PD content is actually in the public domain" [9].
- Attenzione per l'APK: secondo la FAQ, nell'App Store di Apple GPL, LGPL, CC-BY-SA e CC-BY sono in conflitto con i
  termini dello store [9]. Questo è un motivo in più per restare sul solo CC0.

### 2.4 CC0, il testo legale
- La rinuncia vale "for any purpose whatsoever, including without limitation commercial" [7].
- Non copre marchi e brevetti (4a) e non dà garanzie (4b). L'autore "disclaims responsibility for clearing rights of
  other persons" (4c) [7]. Il rischio residuo resta quindi a noi: la provenienza va verificata.

### 2.5 Campioni CC0 concreti (licenza verificata sulla pagina, dicembre 2026)

| Uso | Suono | Licenza sulla pagina | Dati | Note |
|---|---|---|---|---|
| **Motore 4 cilindri, salita di giri / pieno gas** | "Car Engine Contact Recording – Mini Cooper S 2019_Gunning_it" di TheLittleCrow: https://freesound.org/people/TheLittleCrow/sounds/669622/ | Creative Commons 0 [10] | 32 s, WAV 48 kHz/24 bit, stereo (canale sinistro = telaio, destro = blocco motore), 8,8 MB | Registrato con microfoni a contatto: niente vento né prospettiva, quindi ideale da affettare in grani. "Intended to use for a race car asset". Il "4 cilindri" è un dato del modello, **non è scritto sulla pagina**. |
| **Motore 4 cilindri, minimo → giri costanti alti** | "Elantra Engine Idle and Rev" di microman502: https://freesound.org/people/microman502/sounds/865228/ | Creative Commons 0 [11] | 34,6 s, WAV 44,1 kHz/16 bit, mono, 2,9 MB | "long idle, then being revved and held at a higher RPM" (Hyundai Elantra 2004). C'è un tratto a giri costanti da cui ricavare un loop. Cilindri non indicati sulla pagina. |
| **Impatto di lamiera** | "MTLimpt_Metal Impact Medium Bang Resonate x17" di harrisonlace: https://freesound.org/people/harrisonlace/sounds/798843/ | Creative Commons 0 [12] | 26,2 s, 17 colpi, WAV 96 kHz/24 bit stereo, 14,4 MB | "smacking an empty car body with my hand": registrazione originale su una carrozzeria vera, da cui ricavare 17 one-shot. |
| **Colpo di lamiera pesante** | "Hood Impact" di LPA134: https://freesound.org/people/LPA134/sounds/329516/ | Creative Commons 0 [13] | 6,7 s, WAV 48 kHz/24 bit stereo, 1,8 MB | "slam of a car hood in a huge underground car park". Ha un riverbero da parcheggio, quindi va tagliato o filtrato. |

Scartati: "S36-09 Metal foley for car crash" di craigsmith, perché la pagina dice che sono copie di effetti di Hollywood
digitalizzati e il CC0 di chi li ha caricati è dubbio. "Clank Car Crash Collision" di qubodup, perché deriva da un suono
di terzi e la pagina rimanda a "CC BY attribution requirements".

## 3. Formati: Opus, AAC e `decodeAudioData`

### 3.1 Cosa dice il supporto
- `decodeAudioData` accetta "any of the formats supported by the audio element" e riconosce il tipo con lo sniffing [23].
  Il supporto teorico coincide con `<audio>`, ma su iOS la pratica è diversa (vedi sotto).
- **Chrome e Firefox (anche Android)**: Opus in WebM, Ogg e MP4 (Chrome dalla 33, Firefox dalla 15) [14].
  AAC: Chrome solo in MP4; Firefox "relies upon a platform's native support for AAC" [14].
- **Safari, cronologia** (fonti WebKit e Apple):
  - Safari 15 (iOS 15): "new support for the Opus audio codec in WebM containers" [15]. Nella Technology Preview 131,
    sotto **Web Audio**: "Added WebM container support for Vorbis and Opus" [16].
  - Bug 238546 (2022–2024): su iOS **`decodeAudioData` decodificava WebM Opus, mentre `canPlayType` e `<audio>` no**.
    Un ingegnere WebKit, nel 2022: "webm is only supported on macOS and iPadOS. Not iOS" (per `<audio>`).
    Chi ha aperto il bug scrive che con Safari 17.4 il supporto è diventato coerente, ma **nessuno di Apple lo ha
    confermato** [17].
  - Bug 245428: WebM Opus da URL `blob:` non suonava. È stato corretto nel marzo 2024 (276136@main) [18].
  - Safari 17.0: Opus mono/stereo in WebM e MPEG-4 "on macOS Sonoma" [19a]. Safari 17.4: WebM su iOS/iPadOS,
    "WebM is fully supported everywhere", più Vorbis su iOS [19b].
  - Safari 18.4: contenitore **Ogg** per Opus e Vorbis su iOS 18.4 [19c]. Il post non dice se vale anche per
    `decodeAudioData` **[non verificato]**.
  - Safari 27 (WWDC26): corretto un bug per cui "MP4 files containing Opus audio tracks could not be decoded with
    `decodeAudioData`" [19d]. **Opus in MP4 è quindi da evitare** su iOS precedenti al 27.
- **AAC e loop**: l'AAC aggiunge 2112 campioni di "priming" all'inizio e un "remainder" alla fine, che chi riproduce
  deve tagliare [22]. Se il decoder non li taglia, un loop salta. Ogg Opus segnala invece in modo standard il pre-skip
  e il taglio finale (RFC 7845 §4.2, §4.4) [21]. Se i browser rispettino questi dati dentro `decodeAudioData` è
  **[non verificato]**. Rimedio comune ai due formati: i loop si suonano con `loopStart`/`loopEnd` di
  `AudioBufferSourceNode` [23], con punti scelti lontano dai bordi del file.

### 3.2 Scelta
- **Primario: Opus in WebM (`.webm`)**. Funziona in `decodeAudioData` su Chrome, Firefox e Safari iOS 15+ (vedi sopra),
  ha la latenza più bassa tra i codec generici [14] ed è il più leggero a parità di qualità.
- **Ripiego: AAC-LC in `.m4a`**. Secondo MDN è "AAC in an MP4 container is supported by all major browsers" [14].
- **Come si sceglie**: una prova sola, decodificando un `.webm` minuscolo (pochi centinaia di byte), con il risultato
  salvato in `storage`. Non si usa `canPlayType`, che su iOS mentiva per WebM [17]. Il server tiene entrambe le
  versioni; il client ne scarica una.
- **Bitrate** (RFC 6716 §2.1.1 [20]: "48-64 kbit/s for FB mono music", "64-128 kbit/s for FB stereo music". Xiph [20b]:
  64–96 kbit/s per la musica stereo in streaming, 128 kbit/s VBR "pretty much transparent", sotto ~19 kbit/s lo stereo
  viene ridotto a mono):
  - effetti e loop motore **mono, 48–64 kbit/s VBR** (8 KB/s a 64 kbit/s). Mono perché li posiziona il panner;
  - ambienti/musica **stereo, 96 kbit/s VBR**;
  - AAC di ripiego: almeno 96 kbit/s stereo, come indicato da MDN [14].
- **Memoria**: un `AudioBuffer` decodificato è PCM float a 32 bit [23], cioè 192 KB per secondo mono a 48 kHz.
  Il §1 delle specifiche aggiunge che i buffer sono pensati per suoni brevi; per i brani lunghi si usa `<audio>` con
  `MediaElementAudioSourceNode` [23]. Bisogna quindi decodificare solo l'auto in uso e i rivali vicini, e liberare il
  resto quando si cambia auto.

### 3.3 Peso stimato della v1 (da rimisurare)
| Gruppo | Contenuto | Secondi | KB a 64 kbit/s mono |
|---|---|---:|---:|
| Motore, per auto | ~12 s di grani/loop (on-load + off-load) | 12 | ~96 |
| 4 auto | | 48 | ~384 |
| Derapata | 3 loop (rotolamento, ululato, stridio) | 6 | ~48 |
| Crash/lamiera | 10–12 one-shot | 10 | ~80 |
| Ambiente città, vento | 2 loop | 8 | ~64 |
| **Totale** | | | **~0,6 MB** (+ ripiego AAC sul server) |

Tutto si carica **dopo** il primo frame e finisce nella cache del service worker con hash (ticket 09).
Un'idea: caricare per prima l'auto scelta e il resto con `requestIdleCallback`.

## 4. Web Audio su mobile: sblocco, sessione, ciclo di vita, costo

### 4.1 Sblocco (autoplay)
- Chrome (dalla versione 71): un `AudioContext` creato prima di un gesto nasce `suspended` e va ripreso con `resume()`
  dopo il gesto. Il consiglio è di usare `click` [24].
- HTML (WHATWG): gli eventi che danno l'attivazione sono `keydown`, `mousedown`, `pointerdown` **solo se `pointerType`
  è "mouse"**, `pointerup` **se non è mouse**, e `touchend` [25].
  **Conseguenza per `src/audio.ts`**: oggi lo sblocco ascolta `keydown` e `pointerdown`. Con un dito, `pointerdown` non
  dà l'attivazione, quindi il primo tocco rischia di lasciare il contesto sospeso. Bisogna aggiungere `pointerup` (o
  `touchend`/`click`). È una deduzione dalle specifiche, **da verificare sul telefono**.
- Firefox: `media.autoplay.block-webaudio` è vero di default ("sticky activation") [26]. `navigator.getAutoplayPolicy('audiocontext')`
  esiste, ma MDN non riporta su quali browser [26].
- APK Android: `WebSettings.setMediaPlaybackRequiresUserGesture` vale `true` di default [34], quindi anche nella WebView
  serve il gesto. Se Capacitor cambi questo valore è **[non verificato]**.

### 4.2 iOS: interruttore silenzioso e Audio Session
- WebKit: l'`AudioContext` usa di default il tipo `ambient`, quindi l'audio "will be muted if the phone is muted".
  Da iOS 17 `navigator.audioSession.type = "playback"` evita lo stop (commento di un ingegnere WebKit, 2024) [29].
  Safari 16.4 ha aggiunto "a subset of the AudioSession Web API" [28].
- Specifica W3C (Working Draft del 13/11/2024): `ambient` è "mixable with other types of audio"; `playback` è esclusivo;
  l'`AudioContext` ha `ambient` come tipo predefinito. Una telefonata è l'esempio di interruzione, che sospende gli
  `AudioContext` [27].
- Apple (categorie native): Ambient è "Silenced by the Ring/Silent switch" e **non** interrompe l'audio di altre app;
  Playback non viene silenziato e interrompe [30].
- **Scelta**: lasciare `ambient`, come i giochi nativi che non vogliono spegnere la musica dell'utente. Si può aggiungere
  in seguito un'opzione "suona anche col silenzioso" (`playback`), ma non è necessaria per la v1.

### 4.3 Pausa, ripresa, chiamate
- Gli stati dell'`AudioContext` (Web Audio 1.1, WD del 22/09/2026) sono `suspended`, `running`, `closed` e
  **`interrupted`** ("cannot process audio until the interruption ends") [23].
- MDN: su iOS Safari, se l'utente esce dalla pagina o spegne lo schermo, lo stato diventa `interrupted` e va ripreso
  con `resume()` [31]. In Chrome lo stato è solo un "Intent to Prototype" (ottobre 2024): lì `resume()` su un contesto
  interrotto **viene rifiutato** [32].
- Capacitor: `pause` e `resume` vengono da `UIApplication` su iOS e da `onPause`/`onResume` dell'Activity su Android.
  Sul web corrispondono a `visibilitychange` [33]. Se la WebView Android emetta `visibilitychange` alla pausa
  dell'Activity è **[non verificato]**: nell'APK conviene collegare `onAppPause` (`src/platform.ts`) anche all'evento
  `pause` di `@capacitor/app`.
- **Regole**:
  - `onAppPause` → `ctx.suspend()`;
  - `visibilitychange` visibile → `resume()`, con l'errore gestito (il rifiuto è possibile);
  - se lo stato non è `running`, si riprova al prossimo evento di attivazione (§4.1);
  - nessuno `start()` di sorgenti mentre lo stato è diverso da `running`.

### 4.4 Costo CPU
- Le specifiche chiamano il glitch audio "a catastrophic failure", causato anche da "audio DSP trying to do more work
  than is possible in real-time" [23].
- **Nodi nativi o AudioWorklet**: l'AudioWorklet gira sul thread di rendering, in modo sincrono con i nodi nativi [23][35].
  Chrome raccomanda di non generare spazzatura JS al suo interno e di usare WASM e SharedArrayBuffer [36].
  Nessuna fonte primaria dà un confronto di costo. **Scelta**: solo nodi nativi (`AudioBufferSourceNode` con
  `playbackRate`, `GainNode`, `BiquadFilterNode`). Il grano del motore si programma dal thread principale con
  `start(when)` in anticipo di ~100 ms. L'AudioWorklet si valuta solo se la misura mostra un problema.
- **Panner**: HRTF "is somewhat more costly than equalpower" e usa una convoluzione [23]. Sull'altoparlante del telefono
  la resa binaurale non si sente (**stima nostra**). Quindi `equalpower`, oppure `StereoPannerNode` più guadagno in base
  alla distanza.
- **Voci simultanee**: nessuna fonte web primaria indica un numero. La documentazione FMOD (pagina in JS, **non letta
  direttamente** [37]) suggerirebbe 32–128 canali reali. **Budget proposto (da misurare)**:
  - giocatore ≤ 8 voci (2–4 grani del motore, 3 di derapata, vento);
  - rivali: i 2–3 più vicini, 1 voce ciascuno (loop con `playbackRate`);
  - crash ≤ 4 voci, con la più vecchia tagliata;
  - totale ≤ 20.

### 4.5 Mix sul telefono
- **Altoparlante**: i bassi sotto ~200–300 Hz non escono (**stima ingegneristica, non verificata**). Il carattere del
  motore deve quindi stare nelle armoniche medie. La sintesi lo fa già con le due formanti; sui campioni serve un
  passa-alto ~120 Hz e un'enfasi su 1–3 kHz. Da confrontare in cuffia e su altoparlante.
- **Volumi relativi** (punto di partenza):
  - motore del giocatore 0 dB;
  - derapata −4 dB;
  - crash 0/+2 dB, con un picco breve sotto il compressore;
  - rivali −8/−12 dB in base alla distanza;
  - traffico −14 dB;
  - interfaccia −6 dB.
- **Ducking**: sul crash, il bus del motore scende di −6 dB per ~300 ms con `setTargetAtTime`, come raccomandano le
  specifiche per le transizioni morbide [23]. Nel rallentatore: passa-basso sul master e `playbackRate` a 0,6–0,8 sui
  loop.

## 5. Motore: campioni o sintesi (letteratura primaria)

- **Loop a giri fissi + crossfade**: è il metodo di Forza Motorsport 2 (GDC 2007). Lì si legge "Forza uses a lot of loops,
  and we go as high in the rev range as possible"; poi "Mapping recorded engine loops to appropriate physics rpm ranges"
  e "Tuning & pitch issues with loops". Si raccomanda di esporre all'audio RPM, coppia, gas e boost [38].
  Per gli pneumatici: l'ululato inizia "when the tire is pushed toward its peak grip", lo stridio "past its peak grip".
  È il "Most expensive audio system in the game" [38].
- **Studio GDC 2012 (Kastbauer, Nichols)**: i giri e la fondamentale sono legati; le armoniche cambiano con il carico;
  conta la "Difference between on-load and off-load samples"; i problemi tipici sono la "Smoothness between samples"
  e le "Granular imperfections" [39].
- **Granulare / PSOLA da una rampa di giri**: Jagla, Maillard e Martin (JASA 2012) estraggono da **una sola
  registrazione con giri che variano in modo continuo** un insieme di grani, ciascuno lungo un ciclo motore più una
  sovrapposizione. Li concatenano in overlap-add seguendo i giri voluti: "high quality audio restitution with a low
  computational load" [40]. È il metodo adatto ai file che abbiamo davvero (rampe Sonniss 2017/2018, Mini Cooper CC0).
  Anche Unreal ha un motore granulare sperimentale (MotoSynth, con `SetRPM` e sorgenti di accelerazione e decelerazione);
  ho visto solo l'indice delle API, la pagina non si legge senza JS [42] **[parzialmente verificato]**.
- **Sintesi fisica o procedurale**: Baldan e altri (IEEE SIVE 2015) propongono un modello "physically informed" come
  alternativa flessibile ed efficiente ai campioni [41]. L'abstract **non l'ho letto in originale**: IEEE e CORE
  bloccano l'accesso automatico. Doerfler e Wyse (arXiv 2026) scrivono che i metodi fisici "lack the adaptability and
  expressiveness of data-driven models" [43].
- **Per Inzaiamo**:
  - la sintesi di oggi costa 0 KB, si regola per auto e non ha artefatti di loop, ma suona "sintetica";
  - il granulare da rampa costa ~100 KB per auto e una ventina di nodi programmati, e suona vero vicino ai giri
    registrati;
  - il crossfade di loop richiede 6–10 loop dello stesso motore, che **non sono nel bundle gratuito** (§1.3).

  **Prototipo consigliato**: granulare da rampa per un'auto (Fuat, dai file Mini Cooper CC0), messo a confronto con la
  sintesi nello stesso giro. È il "confronto ascoltabile" chiesto dal ticket.

## 6. Musica

- **CC0**: Kenney Music Jingles (CC0, solo jingle) [8]; OpenGameArt con il filtro CC0 [9]; Freesound CC0 [6].
  Senza attribuzione e con uso commerciale, ma va verificata la provenienza (§2.4).
- **Pixabay**: uso libero senza attribuzione; vietato distribuire "on a Standalone basis" (contenuto "in substantially the
  same form") [44]. I termini **non parlano** di giochi, app né di Content ID [44], e i brani sono caricati da utenti.
  C'è quindi un rischio di rivendicazioni che non posso escludere: lo **sconsiglio** per un prodotto commerciale.
- **Incompetech (Kevin MacLeod)**: la versione gratuita "Requires that you credit the music". La licenza a pagamento
  senza attribuzione elenca esempi (spot, presentazioni), **non i giochi**, e non indica il prezzo [45].
  Non è a "zero oneri" senza chiedere.
- **Peso**: un brano stereo da 2 min a 96 kbit/s pesa ~1,4 MB, più di tutto il resto dell'audio (§3.3). Va suonato in
  streaming con `<audio>` e non decodificato in `AudioBuffer` [23].
- **Scelta**: niente musica in gara nella v1. Al massimo un loop CC0 breve nel menu, caricato a richiesta. Lo slider
  "Musica" compare solo se la musica c'è.

## Fonti

1. Sonniss, "GameAudioGDC" (FAQ, bundle 2015–2024, tracklist): https://sonniss.com/gameaudiogdc
2. Sonniss, GDC Bundle License, Version 2.0 (in vigore dal 27/08/2026): https://sonniss.com/gdc-bundle-license/
3. Sonniss, versioni precedenti della licenza: https://sonniss.com/gdc-bundle-license/previous-versions/
4. Sonniss, GDC 2026 Game Audio Bundle: https://gdc.sonniss.com/
5. Tracklist ufficiali (Google Sheets collegati da [1] e [4]):
   2024 e 2021–23 https://docs.google.com/spreadsheets/d/1HAJdNA-QIug2IZjUV-DwCo1IZ-XJ4Vv9gWIaumNScfc ·
   2020 https://docs.google.com/spreadsheets/d/1QqIcxJ7y0Acq3HAj9qQvFgvyeBjJ_7JvX8-GguUHIVk ·
   2019 https://docs.google.com/spreadsheets/d/1-McgwdktLVmctBrI4OGbgIBxeCp0A4KyKJzxOOTP6FY ·
   2018 https://docs.google.com/spreadsheets/d/1h_aunO31U1g-QAxYxziSZn22LVe1eyA4o10KEnXKmIc ·
   2017 https://docs.google.com/spreadsheets/d/1aCBw_dNba_ajYziogKdi1nL7JmdggBwbZXBFSoNCAvY ·
   2016 https://docs.google.com/spreadsheets/d/1CGa_Vbp6tYEUjzaU34w_U9K6Nul0UOF9IhFop3sedvo ·
   2026 https://docs.google.com/spreadsheets/d/1MkoGwA6FfgNXhye9wLnY0gNLvjEp4H2iYXM1YxMI6Qs ·
   2015 (PDF, non analizzato) https://cdn.sonniss.com/storage/2025/05/Tracklist-GDC-GameAudio-Giveaway-Sheet1-1.pdf
6. Freesound, FAQ (licenze, filtro, segnalazioni): https://freesound.org/help/faq/
7. Creative Commons, CC0 1.0 Legal Code: https://creativecommons.org/publicdomain/zero/1.0/legalcode.en
8. Kenney, Support (licenza CC0): https://kenney.nl/support · Audio: https://kenney.nl/assets/category:Audio ·
   Impact Sounds: https://kenney.nl/assets/impact-sounds · Music Jingles: https://kenney.nl/assets/music-jingles
9. OpenGameArt, FAQ: https://opengameart.org/content/faq
10. Freesound, TheLittleCrow, "Car Engine Contact Recording-Mini Cooper S 2019_Gunning_it" (CC0): https://freesound.org/people/TheLittleCrow/sounds/669622/
11. Freesound, microman502, "Elantra Engine Idle and Rev" (CC0): https://freesound.org/people/microman502/sounds/865228/
12. Freesound, harrisonlace, "MTLimpt_Metal Impact Medium Bang Resonate x17" (CC0): https://freesound.org/people/harrisonlace/sounds/798843/
13. Freesound, LPA134, "Hood Impact" (CC0): https://freesound.org/people/LPA134/sounds/329516/
14. MDN, "Web audio codec guide" (Opus, AAC, supporto, bitrate): https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs
15. WebKit, "New WebKit Features in Safari 15": https://webkit.org/blog/11989/new-webkit-features-in-safari-15/
16. WebKit, "Release Notes for Safari Technology Preview 131" (Web Audio: WebM Vorbis/Opus): https://webkit.org/blog/11962/release-notes-for-safari-technology-preview-131/
17. WebKit Bugzilla 238546, "WebM Opus support still inconsistent in Safari 15.4": https://bugs.webkit.org/show_bug.cgi?id=238546
18. WebKit Bugzilla 245428, "Safari 16 cannot play WebM Opus from blob URL": https://bugs.webkit.org/show_bug.cgi?id=245428
19. WebKit: (a) Safari 17.0 https://webkit.org/blog/14445/webkit-features-in-safari-17-0/ ·
    (b) Safari 17.4 https://webkit.org/blog/15063/webkit-features-in-safari-17-4/ ·
    (c) Safari 18.4 https://webkit.org/blog/16574/webkit-features-in-safari-18-4/ ·
    (d) WWDC26, Safari 27 beta https://webkit.org/blog/17967/news-from-wwdc26-webkit-in-safari-27-beta/
20. IETF RFC 6716, Opus, §2.1.1: https://www.rfc-editor.org/rfc/rfc6716 · (b) Xiph, "Opus Recommended Settings": https://wiki.xiph.org/Opus_Recommended_Settings
21. IETF RFC 7845, Ogg Opus (pre-skip §4.2, end trimming §4.4): https://www.rfc-editor.org/rfc/rfc7845
22. Apple, Technical Note TN2258 "AAC Audio – Encoder Delay and Synchronization": https://developer.apple.com/library/archive/technotes/tn2258/_index.html
23. W3C, Web Audio API 1.1, Working Draft del 22/09/2026 (AudioContextState, decodeAudioData, AudioBuffer, PannerNode §6.3.2, §7.3–7.4): https://www.w3.org/TR/webaudio-1.1/
24. Chrome for Developers, "Autoplay policy in Chrome": https://developer.chrome.com/blog/autoplay
25. WHATWG HTML, "activation triggering input event": https://html.spec.whatwg.org/multipage/interaction.html#activation-triggering-input-event
26. MDN, "Autoplay guide for media and Web Audio APIs": https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay
27. W3C, Audio Session API, Working Draft del 13/11/2024: https://www.w3.org/TR/audio-session/
28. Apple, Safari 16.4 Release Notes ("Added support for a subset of the AudioSession Web API", letto dal JSON della pagina): https://developer.apple.com/documentation/safari-release-notes/safari-16_4-release-notes
29. WebKit Bugzilla 237322, "webaudio api is muted when the iOS ringer is muted": https://bugs.webkit.org/show_bug.cgi?id=237322
30. Apple, Audio Session Programming Guide, "Audio Session Categories and Modes" (archivio): https://developer.apple.com/library/archive/documentation/Audio/Conceptual/AudioSessionProgrammingGuide/AudioSessionCategoriesandModes/AudioSessionCategoriesandModes.html
31. MDN, `BaseAudioContext.state` (iOS e `interrupted`): https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state
32. blink-dev, "Intent to Prototype: AudioContext Interrupted State" (25/10/2024): https://groups.google.com/a/chromium.org/g/blink-dev/c/GgSvU1BZZRU
33. Capacitor, App API (`pause`, `resume`, `appStateChange`): https://capacitorjs.com/docs/apis/app
34. Android Developers, `WebSettings.setMediaPlaybackRequiresUserGesture`: https://developer.android.com/reference/android/webkit/WebSettings#setMediaPlaybackRequiresUserGesture(boolean)
35. Chrome for Developers, "Enter Audio Worklet": https://developer.chrome.com/blog/audio-worklet
36. Chrome for Developers, "Audio worklet design pattern": https://developer.chrome.com/blog/audio-worklet-design-pattern
37. FMOD, "Core API – Managing Resources" (pagina in JS, contenuto **non letto**): https://fmod.com/docs/2.03/api/managing-resources-in-the-core-api.html
38. GDC 2007, Turn 10, "Forza Motorsport 2: Advanced Audio Techniques for Racing Games" (slide): https://media.gdcvault.com/gdc07/slides/S3852i1.pdf
39. GDC 2012, D. Kastbauer e D. Nichols, "Racing Games: A Sound Study" (slide): https://media.gdcvault.com/gdc2012/slides/Audio%20Track/Damian_Kastbauer/Damian_Kastbauer_Audio_RaceSoundStudy.pdf
40. J. Jagla, J. Maillard, N. Martin, "Sample-based engine noise synthesis using an enhanced pitch-synchronous overlap-and-add method", JASA 132(5):3098–3108, 2012 (abstract da Crossref): https://doi.org/10.1121/1.4754663
41. S. Baldan, H. Lachambre, S. Delle Monache, P. Boussard, "Physically informed car engine sound synthesis for virtual and augmented environments", IEEE SIVE 2015 (abstract non letto): https://doi.org/10.1109/SIVE.2015.7361287
42. Epic Games, Unreal Engine API, plugin MotoSynth: https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/MotoSynth
43. R. Doerfler, L. Wyse, "Physics-Informed Neural Engine Sound Modeling with Differentiable Pulse-Train Synthesis", arXiv 2603.09391 (2026): https://arxiv.org/abs/2603.09391
44. Pixabay, License summary: https://pixabay.com/service/license-summary/ · Terms (agg. 20/10/2026): https://pixabay.com/service/terms/
45. Incompetech, licenze: https://incompetech.com/music/royalty-free/licenses/

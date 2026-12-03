# Materiali PBR CC0 e pipeline KTX2

Type: prototype
Status: resolved

## Question

Quanto realismo danno texture PBR CC0 (ambientCG, Poly Haven) in un atlante KTX2?
- Materiali: asfalto con usura e chiazze, intonaco, tufo, pietra di Erice, basolato, cemento.
- Quanto costano in VRAM, peso e fps?
- Dove togliere `flatShading`?
Fatto quando: VRAM ≤ 64 MB, draw call invariate, peso ≤ +400 KB. Asfalto bagnato da materiale come nel ticket 04.
Tocca solo i materiali: può andare in parallelo alla sessione sulla salita.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Answer

**Grana da una texture di dettaglio CC0 che modula i colori che ci sono già; niente KTX2 per ora.** (2026-12-03, branch
`wayfinder/14-materiali`, commit 1baa2d5, già riportato sopra la rete stradale nuova (124638e); non ancora unito al main perché la sessione sulla salita ha `terrain.ts` aperto)

- **Come funziona:** `src/ground.ts`.
  - **Texture:** `dettaglio.jpg` da 512² (R asfalto, G suolo secco, B roccia) più `lastre.jpg` da 512² per i
    marciapiedi. Vengono da ambientCG: Asphalt033, Ground110, Rock051, PavingStones128, tutte CC0 ("free to use without
    attribution - even in commercial circumstances", https://docs.ambientcg.com/license/). Sono passa-alto in scala di
    grigi con lo stesso contrasto (σ ≈ 28/255).
  - **Proiezione:** dall'alto in metri, di lato sulle facce ripide (cordoli, scarpate). Una lettura per pixel, due sui
    marciapiedi.
  - **Macchie larghe:** rumore procedurale (`mx_noise_float`), che rompe la ripetizione.
  - **Scelta del canale:** dalla luminosità del colore (scuro = asfalto) e dalla pendenza (ripido = roccia).
  - **Distanza:** la grana sfuma tra 150 e 600 m.
- **Dove si applica:** terreno e fascia delle strade in salita (`hazeMaterial`), strade in piano, incroci e marciapiedi
  (`detailMaterial`). Gli edifici restano con le facciate procedurali di `facades.ts`.
- **Misure**, sugli stessi punti di prima:

  | Misura | Prima | Dopo |
  |---|---|---|
  | Draw call | Fardella 183, attacco SP31 156, metà SP31 146, Porta Trapani 192 | invariate |
  | Triangoli | - | invariati |
  | Peso | - | +205 KB di JPG (caricati dopo l'avvio, non lo bloccano), +2,3 KB di JS gzip |
  | VRAM | - | ~2,8 MB |

  `npm test` è verde (4/4 dopo il riallineamento, test della rete compreso, sul server del worktree).
- **Niente KTX2:** due 512² non lo giustificano, e il transcoder Basis peserebbe più delle texture all'avvio
  (ticket 09). Va adottato quando le texture crescono (landmark, ticket 18). Il punto è segnato con un commento
  `ponytail:` in `ground.ts`.
- **Provato e scartato:** le normali lisce sul terreno. Mettono in risalto gli scavi sotto le strade come linee scure.
  È da rivedere nel ticket 16, dopo il rifacimento del terreno.
- **Da misurare sul telefono:** gli fps con l'HUD. Lo shader aggiunge 1-2 letture di texture e due rumori per pixel di
  suolo. Qui si è potuto provare solo il backend WebGL2 in software.
- **Inquadrature:** prima/dopo e il foglio `confronto.png` in `../Inzaiamo-14/tmp-vista/t14/` (fuori dal repo).
- **Strade dentro Erice:** prendono poca grana. Si sistemano col basolato nel ticket 17 (stile per quartiere).

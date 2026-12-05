# Costa e lontano

Type: prototype
Status: resolved
Blocked by: 22

## Question

Come si rendono la costa e la vista da lontano?
- Saline con i colori delle vasche.
- Sagome delle Egadi.
- Mare con onde in TSL.
- HLOD della città vista da Erice.
Il belvedere di Erice deve far riconoscere Trapani e le isole.

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Answer

Implementato (2026-12-05) in `src/backdrop.ts`, `src/city.ts` (`sea()`), `src/sky.ts` e `src/main.ts`:

- **Mare Mediterraneo in TSL (`src/city.ts` `sea()` + `farSea` in `src/backdrop.ts`):**
  - Mare vicino (`sea()`): due strati di onde direzionali animate in deriva opposta (attenuate con la distanza), gradiente turchese costiero (`#1b667a`) → blu Tirreno al largo (`#0f3d59`), leggere creste chiare e foschia atmosferica in TSL verso `hazeColor` (`fog: false`) per raccordarsi senza stacchi col mare lontano.
  - Mare lontano (`farSea`, 48 triangoli scalati attorno alla camera entro `camera.far`, raggio `55 km`): elimina il muro bianco oltre i `2,5 km` dal Belvedere di Erice e da Porta Trapani, mantenendo il mare blu scintillante fino all'orizzonte su tutte e 3 le atmosfere.
- **Sagome reali delle 3 isole Egadi unite in 1 sola mesh (`src/backdrop.ts`, `-2` draw call):**
  - Favignana a farfalla (dorsale centrale di Monte Santa Caterina `314 m` + ali est/ovest), Levanzo compatta con pareti calcaree (`278 m`), Marettimo montuosa frastagliata (`686 m`), con foschia dinamica verso `hazeColor` (Pomeriggio / Tramonto / Sera bagnata).
- **HLOD Costa di Trapani + Saline di Trapani e Paceco (`src/backdrop.ts`, 1 mesh attiva in salita/Erice):**
  - Falce di Trapani dai poligoni reali `data.land` + costa meridionale naturale verso Paceco/Marsala.
  - Mosaico delle Saline di Trapani e Paceco a sud del porto (`17` file di vasche con argini chiari, palette reale rosa salmone Dunaliella, turchese salmastro, ocra e sale bianco, cumuli di sale e 4 sagome di mulini con tetto rosso).
  - Skyline HLOD della città di Trapani dai veri edifici LiDAR (`celle 55×55 m` in pianura, tufo dorato in centro storico + intonaci chiari su Fardella/Casa Santa + Torre di Ligny e Colombaia), spento a livello mare (`cam.y <= 42 && cam.x <= 1700`) così non aggiunge nessuna draw call in città.
- **Misure (`tmp-vista/shot.mjs`, prima → dopo):**
  - `01-fardella`: `335k` → **`322k` tri (`-13k`)**, `23` → **`22` call (`-1`)**
  - `02-ligny`: `154k` → **`141k` tri (`-13k`)**, `16` → **`15` call (`-1`)**
  - `03-sp31-attacco`: `339k` → **`333k` tri (`-6k`)**, `25` → **`25` call (`+0`)**
  - `04-sp31-tornanti`: `390k` → **`383k` tri (`-7k`)**, `24` → **`24` call (`+0`)**
  - `05-porta-trapani`: `430k` → **`423k` tri (`-7k`)**, `23` → **`23` call (`+0`)**
  - `06-belvedere`: `441k` → **`434k` tri (`-7k`)**, `23` → **`23` call (`+0`)**
  - Panorama Belvedere in-game (`10-saline-belvedere`): **`380k` tri · `22` call**, Trapani + Saline colorate + mare blu + Egadi pienamente riconoscibili.
  - **Peso gzip (`npm run build`):** `+2,68 KB` JS gzip (`main` + `traffic`), `0 KB` immagini/modelli extra.
  - **Test (`npm test`):** **5/5 verdi** (`difetti della rete: 2410` invariati).

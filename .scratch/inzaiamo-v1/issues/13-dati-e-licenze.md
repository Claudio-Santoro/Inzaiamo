# Dati e licenze per il realismo

Type: research
Status: resolved

## Question

Quali dati aperti possiamo davvero usare, con licenza compatibile con un uso commerciale futuro?
- LiDAR MASE PST-A della Sicilia: DTM 1-2 m, e anche il DSM? Copre Trapani ed Erice?
- Ortofoto SITR del 2019 a 20 cm.
- ESA WorldCover 10 m.
- Sentinel-2.
Per ognuno: licenza, attribuzione, formato e download.
La scheda MASE non nomina una licenza: va preparata l'email per `gn@mase.gov.it` e per il SITR (la manda l'utente).
Fatto quando: c'è la tabella licenze-attribuzioni verificata sulle fonti primarie e la riga dei crediti è pronta (IT+EN).

Ricerca: `docs/research/realismo-mondo.md`. Prova: inquadrature prima/dopo dai sei punti fissi (`tmp-vista/shot.mjs`), triangoli, draw call, fps HUD (preset Medio), peso gzip, `npm test`.

## Answer

Verifica del 2026-12-03 sulle fonti primarie. Le prove (immagini WMS e GetFeatureInfo) sono nello scratchpad, non nel repo.

| Dato | Licenza (fonte primaria) | Copertura sul riquadro di gioco | Come si scarica | Verdetto |
|---|---|---|---|---|
| **LiDAR MASE PST-A 2 m: DTM, DSM FIRST, DSM LAST** (volo 2008-2011) | **CC BY 4.0** con citazione della paternità: pagina di distribuzione PST e note legali del Geoportale Nazionale [1][2]; scheda del dataset: CC_BY_4_0 [3] | **Trapani città, porto e Casa Santa: sì** (in centro DTM 4,1 m, DSM 21,0 m: un edificio di ~17 m). **Erice, funivia e SP31: no** (NoData): il volo copre la fascia costiera | Solo dall'app web https://sim.mase.gov.it/pst/ (ArcGIS, fino a 6 GB per richiesta) [1]. Il WMS dà solo immagini; il WCS non espone coperture | **Sì, per Trapani**: altezze degli edifici dall'nDSM (DSM FIRST − DTM) e suolo a 2 m in città. Sul monte resta TINITALY |
| LiDAR MASE 1 m | CC BY 4.0 [4] | Nessun dato sul riquadro: copre solo le aste fluviali | - | No |
| **ESA WorldCover 10 m 2021 v200** | **CC BY 4.0** [5][6] | Tessera `N36E012` (39 MB) | `https://esa-worldcover.s3.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N36E012_Map.tif`, senza account | **Sì** (territorio, vegetazione) |
| **Sentinel-2** (Copernicus) | Accesso libero, pieno e aperto; riproduzione, distribuzione e modifica consentite (Reg. UE 1159/2013) [7] | Tutto | Copernicus Data Space o COG pubblici; il composito senza nuvole va fatto da noi | **Sì** (tinta del territorio da lontano) |
| Mosaico EOX Sentinel-2 cloudless | **CC BY-NC-SA 4.0**; per l'uso commerciale serve una licenza EOX a pagamento [8] | Tutto | - | **No** (non commerciale) |
| Ortofoto SITR 2019 20 cm | Il servizio dichiara `copyrightText: "AGEA"` [9]; la CC BY 4.0 del SITR vale per i dati scaricabili senza costi di cessione [10] e non nomina le ortofoto | Tutto | Solo ImageServer | **No**; solo come riferimento a occhio |
| Modelli di elevazione SITR (ATA 2007-08, 2012-13) | Da fotogrammetria, non LiDAR; download non trovato [11] | ? | - | Non serve: c'è il LiDAR MASE |

**Niente email da mandare**: le licenze che servono sono pubblicate. Resta un solo passo manuale per l'utente.
- Scaricare dall'app PST i tre GeoTIFF 2 m (DTM, DSM FIRST, DSM LAST) del riquadro lat 37,99-38,08 / lon 12,48-12,64
  (il riquadro di gioco, origine 38.0193, 12.5250).
- Metterli fuori dal repo: servono solo agli script di bake, come lo zip di TINITALY.

**Crediti da aggiungere** in `index.html` e nei crediti, **solo quando il dato entra davvero nel gioco** (IT+EN in `i18n.ts`):
- LiDAR: `Rilievo LiDAR: MASE, Piano Straordinario di Telerilevamento (CC BY 4.0), modificato` /
  `LiDAR survey: Italian Ministry of Environment (MASE), PST (CC BY 4.0), modified`.
- WorldCover: `© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium`.
  Testo obbligatorio dal produttore [5], uguale nelle due lingue.
- Sentinel-2: `Contains modified Copernicus Sentinel data [anno]` [7], uguale nelle due lingue.

**Conseguenze sugli altri ticket**
- 16: territorio colorato con WorldCover e Sentinel-2. Il DTM LiDAR serve solo in città.
- 17: altezze degli edifici dall'nDSM a Trapani e Casa Santa. Erice non è coperta: lì si usano OSM e una variazione
  procedurale (il borgo è basso e uniforme).

Fonti:
1. https://gn.mase.gov.it/portale/distribuzione-dati-pst
2. https://gn.mase.gov.it/portale/note-legali
3. https://data.europa.eu/api/hub/search/datasets/m_amte-299fn3-1a03dbd9-1a07-419f-b396-247e06a1cb2d
4. https://geodati.gov.it/resource/id/m_amte:299FN3:8740c0d0-8f32-4e85-9856-42f8b88853da
5. https://esa-worldcover.org/en/data-access
6. https://registry.opendata.aws/esa-worldcover-vito/
7. https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice
8. https://cloudless.eox.at/documentation/license
9. https://map.sitr.regione.sicilia.it/gis/rest/services/ortofoto/ortofoto_2019_20cm_sicilia/ImageServer?f=pjson
10. https://www.sitr.regione.sicilia.it/licenza-duso/
11. https://www.sitr.regione.sicilia.it/riprese-aereee/volo-anni-2012-2013/

Copertura verificata con WMS GetMap e GetFeatureInfo su `http://wms.pcn.minambiente.it/ogc?map=/ms_ogc/WMS_v1.3/servizi-LiDAR/LIDAR_SICILIA.map`
(livelli `EL.LIDAR.SICILIA.2x2.DTM`, `.DSM_FIRST`, `.DSM_LAST`).

## Comments

**2026-12-03: download fatto.** 11 tessere 2 m × (DTM, DSM First, DSM Last) = 33 GeoTIFF, in `~/dati/lidar-trapani/`
(fuori dal repo: zip originali e `tif/`).
- **Tessere:** `C3798124{8}`, `C3798125{0,2}`, `C3800124{8}`, `C3800125{0,2,4}`, `C3802124{8}`, `C3802125{0,2,4}`. Il nome è
  l'angolo in basso a sinistra in centesimi di grado; ogni tessera misura 0,02° per lato.
- **Formato:** float32 non compresso, EPSG:4326, 1000×1000 pixel da 0,00002°, NoData −9999.
- **Controllo:** in centro a Trapani (38,0170, 12,5100) DTM 4,13 m e DSM 21,11 m, cioè un edificio di 17 m.
- **Costa nord** (righe 38,04-38,06, lon 12,54-12,64): ha dati, ma non è ancora scaricata. Serve solo per il ticket 20.

Per rifarlo senza l'interfaccia dell'app PST (API pubblica, senza autenticazione):
1. **Tessere:** `GET https://gis.platform.sim.mase.gov.it/portalgis/rest/services/Hosted/Grigliato_lidar/FeatureServer/1/query?where=tavola IN ('C38001250_0202',…)&outFields=*&returnGeometry=false&f=json`.
   Il livello 1 è la griglia 2x2. Restituisce `fid`, `contratto` (140) e `regione`.
2. **Richiesta:** `POST https://sim.mase.gov.it/core/api/esri/api/v1/downloads` con questo corpo JSON:
   `{"canale":"PST2","prodotto":"LIDAR_2014","layer":"dtm_2x2|dsm_first_2x2|dsm_last_2x2","tileList":[{"fid","tavola","regione","contratto"}],"metadataList":[]}`.
   Risponde con `idSessione`. Massimo 20 tessere per richiesta.
3. **Notifica:** `GET …/downloads/{idSessione}/events` è uno stream di eventi con `idFile`. Lì `METADATA_WARNING` vuol dire solo che
   manca l'XML dei metadati.
4. **File:** `GET …/downloads/{idSessione}/file/{idFile}`.

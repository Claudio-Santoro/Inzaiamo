// Landmark modellati in Blender (ticket 18 e 67): GLB con colori nei vertici, un materiale con grana pietra/tufo TSL,
// orientati come il gioco (x est, z sud) e posati sulle impronte OSM (solo grafica: le collisioni restano quelle
// degli edifici OSM in city.ts, così la fisica non cambia). Dal ticket 67 i GLB di una zona (fette del centro storico,
// città e Casa Santa, Erice) si fondono in una mesh sola: 1 draw call per zona invece di una per monumento. Include la Funivia
// Trapani–Erice con piloni, funi e 16 cabine animate in 1 InstancedMesh (fuori dal passo fisso), le Mura di Tramontana
// (solide, collisioni in city.ts), i fari architetturali di sera (Milestone 5) e il muro del carcere (ticket 67).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vertexColor, positionWorld, positionLocal, normalLocal, cameraPosition, distance, smoothstep, float, mx_noise_float, color, exp, abs, cos, attribute, mix } from 'three/tsl';
import { nightMix } from './facades';
import lignyUrl from './models/ligny.glb?url';
import castelloUrl from './models/castello-venere.glb?url';
import balioUrl from './models/torri-balio.glb?url';
import duomoUrl from './models/duomo-erice.glb?url';
import portaUrl from './models/porta-trapani.glb?url';
import cattedraleUrl from './models/cattedrale-trapani.glb?url';
import gesuitiUrl from './models/gesuiti-trapani.glb?url';
import funiviaUrl from './models/funivia-stazione.glb?url';
import purgatorioUrl from './models/purgatorio-trapani.glb?url';
import agostinoUrl from './models/agostino-trapani.glb?url';
import badiaUrl from './models/badia-nuova-trapani.glb?url';
import senatorioUrl from './models/senatorio-trapani.glb?url';
import stadioUrl from './models/stadio-trapani.glb?url';
import palailioUrl from './models/palailio-trapani.glb?url';
import annunziataUrl from './models/annunziata-trapani.glb?url';
import sanNicoloUrl from './models/san-nicolo-trapani.glb?url';
import sanDomenicoUrl from './models/san-domenico-trapani.glb?url';
import sanPietroUrl from './models/san-pietro-trapani.glb?url';
import sacroCuoreUrl from './models/sacro-cuore-trapani.glb?url';
import statuaVE2Url from './models/statua-ve2-trapani.glb?url';
import tritoneUrl from './models/tritone-trapani.glb?url';
import cadutiUrl from './models/caduti-trapani.glb?url';
import ausiliatriceUrl from './models/ausiliatrice-trapani.glb?url';

export type LandmarkSpec = {
  name: string;
  url: string;
  x: number;
  z: number;
  yaw?: number;
  /** Se > 0, nasconde dalla grafica di city.ts gli edifici OSM entro questo raggio (mantenendo le collisioni). */
  hideRadius?: number;
  /** Centri (media dei vertici, come city.ts) degli edifici OSM da nascondere: per i modelli grandi, dove un raggio
   *  prenderebbe anche edifici vicini che il modello non copre (collisioni invisibili). */
  hide?: [number, number][];
  /** Tinta correttiva moltiplicativa (es. pietra più grigia per la Torre di Ligny). */
  tint?: string;
  /** Fari architetturali dal basso di sera (intensità; 0 o assente: spenti). */
  uplight?: number;
  /** Collisioni dei monumenti senza edificio OSM sotto (statue, fontane): scatole [dx, dz, hx, hy, hz, yaw] nel
   *  riferimento del modello (ruotate con `yaw`), appoggiate a terra. */
  solid?: [number, number, number, number, number, number][];
};

// Fontana del Tritone: vasca ottagonale (area OSM 561245814, raggio 10,3 m al vertice): un bordo solido per lato.
const TRITONE_BORDO = Array.from({ length: 8 }, (_, k): [number, number, number, number, number, number] => {
  const a = Math.PI / 8 + (k * Math.PI) / 4, rm = 10.3 * Math.cos(Math.PI / 8) - 0.35;
  return [rm * Math.cos(a), -rm * Math.sin(a), 0.35, 0.38, 4.1, Math.atan2(-Math.sin(a), -Math.cos(a))];
});

// Stazioni della Funivia Trapani–Erice ai capi della linea OSM `aerialway=gondola` (way 933137166, ticket 49): valle in Via
// Capua a Casa Santa, monte sotto Porta Trapani; prima la valle era 318 m più su verso il monte.
const FUNIVIA_VALLE: [number, number] = [2300.3, -562.8];
const FUNIVIA_MONTE: [number, number] = [5036.1, -1910.2];
const FUNIVIA_YAW = Math.atan2(FUNIVIA_MONTE[0] - FUNIVIA_VALLE[0], FUNIVIA_MONTE[1] - FUNIVIA_VALLE[1]);

/** Tutti i landmark GLB di Trapani ed Erice (coordinate di gioco, m). */
export const LANDMARKS: LandmarkSpec[] = [
  { name: 'Torre di Ligny', url: lignyUrl, x: -2460.3, z: -34.78, yaw: 0, hideRadius: 30, tint: '#d6d4cc', uplight: 1 },
  // Centro storico sulle impronte OSM, facciata verso la strada (Milestone 5: San Lorenzo e Gesuiti erano su altri isolati)
  { name: 'Cattedrale di San Lorenzo', url: cattedraleUrl, x: -1503.0, z: 369.7, yaw: 1.37, hideRadius: 6, uplight: 1 },
  { name: 'Collegio dei Gesuiti', url: gesuitiUrl, x: -1404.0, z: 408.5, yaw: -0.233, hideRadius: 10, uplight: 1 },
  { name: 'Anime Sante del Purgatorio', url: purgatorioUrl, x: -1560.8, z: 490.3, yaw: 2.919, hideRadius: 6, uplight: 1 },
  { name: "Sant'Agostino", url: agostinoUrl, x: -1330.6, z: 497.7, yaw: -1.98, hideRadius: 9, uplight: 0.8 },
  { name: 'Badia Nuova', url: badiaUrl, x: -1305.8, z: 292.7, yaw: 2.794, hideRadius: 6, uplight: 0.8 },
  { name: 'Palazzo Senatorio e Torre dell\'Orologio', url: senatorioUrl, x: -1350.0, z: 437.8, yaw: -1.753, hideRadius: 10, uplight: 1.1 },
  { name: 'Porta Trapani', url: portaUrl, x: 5144.9, z: -1886.0, yaw: -1.141 },
  { name: 'Real Duomo di Erice', url: duomoUrl, x: 5178.0, z: -1984.0, yaw: -0.78, hideRadius: 24 },
  { name: 'Torri del Balio', url: balioUrl, x: 5681.5, z: -1880.0, yaw: -0.22, hideRadius: 22 },
  { name: 'Castello di Venere', url: castelloUrl, x: 5786.1, z: -1813.5, yaw: -0.71, hideRadius: 55, uplight: 1.2 },
  { name: 'Funivia Valle', url: funiviaUrl, x: FUNIVIA_VALLE[0], z: FUNIVIA_VALLE[1], yaw: FUNIVIA_YAW + Math.PI, hideRadius: 14 },
  { name: 'Funivia Monte', url: funiviaUrl, x: FUNIVIA_MONTE[0], z: FUNIVIA_MONTE[1], yaw: FUNIVIA_YAW, hideRadius: 12 },
  // Ticket 67: centro e asse lungo dalle impronte OSM (rettangolo minimo), facciata verso la strada più vicina.
  // Stadio: centro della pista di places.ts, asse lungo il campo; sostituisce tribuna, gradinata e curva nord OSM.
  { name: 'Stadio Polisportivo Provinciale', url: stadioUrl, x: 1816.6, z: -1045.5, yaw: 0.066, hide: [[1763, -1040], [1865, -1096.6], [1798.3, -1134.8]] },
  { name: 'PalaIlio', url: palailioUrl, x: 47.8, z: 539.1, yaw: 0.706, hide: [[48, 539.5]] },
  { name: "Santuario dell'Annunziata", url: annunziataUrl, x: 1478.6, z: 21.1, yaw: -1.518, hide: [[1476.5, 24.7]], uplight: 1 },
  { name: 'Basilica di San Nicolò', url: sanNicoloUrl, x: -1229.4, z: 296.5, yaw: -1.235, hide: [[-1217.3, 293.5]], uplight: 0.9 },
  { name: 'San Domenico', url: sanDomenicoUrl, x: -1136.6, z: 259.9, yaw: -1.201, hide: [[-1132.8, 257.4]], uplight: 0.9 },
  { name: 'San Pietro', url: sanPietroUrl, x: -961.6, z: 499.4, yaw: 1.949, hide: [[-958.8, 497.3]], uplight: 0.9 },
  { name: 'Sacro Cuore', url: sacroCuoreUrl, x: 95.6, z: -92.3, yaw: 0.144, hide: [[104.3, -80.5]], uplight: 0.8 },
  // Ticket 71, zona Via Fardella e viali (posizioni dai nodi e dalle aree OSM, foto Commons in docs/research/71-fardella.md)
  { name: 'Monumento a Vittorio Emanuele II', url: statuaVE2Url, x: -702, z: 35, yaw: 0, uplight: 1.2, solid: [[0, 0, 2.9, 3.2, 2.9, 0]] },
  { name: 'Fontana del Tritone', url: tritoneUrl, x: -691.1, z: 103.75, yaw: 0.556, uplight: 0.8, solid: [...TRITONE_BORDO, [0, 0, 2.6, 2, 2.6, 0]] },
  { name: 'Monumento ai Caduti', url: cadutiUrl, x: -900, z: 74, yaw: 0, uplight: 1.2, solid: [[0, 0, 3.3, 3, 3.3, 0]] },
  { name: 'Maria Santissima Ausiliatrice', url: ausiliatriceUrl, x: -475.7, z: 71.9, yaw: -2.997, hide: [[-477.35, 72.23]], uplight: 0.8 },
];

/** Ritorna true se l'edificio OSM centrato in (cx, cz) va nascosto dalla grafica perché sostituito da un landmark GLB. */
export function isReplacedByLandmark(cx: number, cz: number) {
  for (const l of LANDMARKS) {
    if (l.hideRadius && Math.hypot(cx - l.x, cz - l.z) < l.hideRadius) return true;
    if (l.hide?.some(([x, z]) => Math.hypot(cx - x, cz - z) < 1)) return true;
  }
  return false;
}

/** Materiale TSL condiviso per i landmark: colori nei vertici + grana pietra/tufo siciliano + roughness viva.
 *  `uplight`: fari caldi dal basso di sera (solo pareti, coni a ventaglio, sfumano salendo da `y0`): costo quasi zero.
 *  `merged`: per le mesh fuse dei GLB, intensità dei fari (`up`), quota dal piede del monumento (`uy`) e luci che si
 *  accendono di sera (`glow`, fari dello stadio) stanno nei vertici. */
function stoneLandmarkMaterial(tintHex?: string, uplight = 0, y0 = 0, merged = false) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0.04, flatShading: true });
  const distFade = float(1).sub(smoothstep(90, 550, distance(positionWorld, cameraPosition)));
  const g1 = mx_noise_float(positionWorld.mul(0.32));
  const g2 = mx_noise_float(positionWorld.mul(1.85));
  const grain = g1.mul(0.55).add(g2.mul(0.45));
  let col: any = vertexColor();
  if (tintHex) col = col.mul(color(tintHex));
  m.colorNode = col.mul(float(1).add(grain.mul(0.14).mul(distFade)));
  m.roughnessNode = float(0.86).add(grain.mul(0.08)).clamp(0.76, 0.96);
  if (uplight || merged) {
    const y = merged ? attribute('uy', 'float') : positionLocal.y.sub(y0);
    const fall = exp(y.negate().div(5)).mul(0.92).add(0.08).mul(smoothstep(-0.3, 0.8, y));
    const cones = cos(positionLocal.x.mul(0.7)).mul(cos(positionLocal.z.mul(0.7))).mul(0.5).add(0.5);
    const walls = float(1).sub(abs(normalLocal.y));
    const k = merged ? attribute('up', 'float').mul(0.2) : float(uplight * 0.2);
    const up = col.rgb.mul(color('#ffcf9c')).mul(nightMix.mul(k).mul(fall).mul(cones).mul(walls));
    m.emissiveNode = merged ? up.add(col.rgb.mul(attribute('glow', 'float')).mul(mix(float(0.18), float(1.6), nightMix))) : up;
  }
  return m;
}

/** Carica i landmark GLB e costruisce piloni, funi e cabine animate della Funivia Trapani–Erice. */
export function addLandmarks(
  scene: THREE.Scene,
  level: (x: number, z: number) => number = () => 0,
  paved: (x: number, z: number) => boolean = () => false,
  seaY = -0.8,
) {
  const loader = new GLTFLoader();
  const mat = stoneLandmarkMaterial(undefined, 0, 0, true);
  // Ogni GLB portato al suo posto, con tinta, fari e glow nei vertici; i GLB della stessa zona in 1 mesh. Con celle da
  // 800 m a Fardella se ne vedevano 3 (Sacro Cuore, PalaIlio, Annunziata: 102 draw call in ?misura); la zona città ha
  // ~5k triangoli in tutto, si disegna intera. Il centro storico (~20k) a fette da 400 m: intero, da Villa Margherita
  // portava i triangoli oltre il budget (704k).
  const bake = (l: LandmarkSpec, g: { scene: THREE.Object3D }) => {
    const y = Math.max(0, level(l.x, l.z)); // in piano 0 come prima; sul rilievo (LIFT 4 m, ticket 68) la sua quota
    g.scene.position.set(l.x, y, l.z);
    g.scene.rotation.y = l.yaw ?? 0;
    g.scene.updateMatrixWorld(true);
    const out: THREE.BufferGeometry[] = [], tint = new THREE.Color(l.tint ?? '#ffffff');
    g.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      src.applyMatrix4(mesh.matrixWorld);
      const pos = src.getAttribute('position'), c = src.getAttribute('color'), n = pos.count;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', pos);
      geo.setAttribute('normal', src.getAttribute('normal'));
      const col = new Float32Array(n * 3), uy = new Float32Array(n), glow = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const r = c ? c.getX(i) : 1, gg = c ? c.getY(i) : 1, b = c ? c.getZ(i) : 1;
        glow[i] = r > 0.99 && gg > 0.85 && b > 0.5 ? 1 : 0; // LAMP di build-landmarks.py (#fffbe8: l'export glTF lo dà come 1, 0.92, 0.62)
        col[i * 3] = r * tint.r; col[i * 3 + 1] = gg * tint.g; col[i * 3 + 2] = b * tint.b;
        uy[i] = pos.getY(i) - y;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('uy', new THREE.BufferAttribute(uy, 1));
      geo.setAttribute('up', new THREE.BufferAttribute(new Float32Array(n).fill(l.uplight ?? 0), 1));
      geo.setAttribute('glow', new THREE.BufferAttribute(glow, 1));
      out.push(geo);
      if (src !== mesh.geometry) src.dispose();
    });
    return out;
  };
  const zones = new Map<string, LandmarkSpec[]>();
  for (const l of LANDMARKS) {
    const k = l.x < -800 ? `centro${Math.floor(l.x / 400)}` : l.x > 4000 ? 'erice' : 'citta';
    zones.set(k, [...(zones.get(k) ?? []), l]);
  }
  for (const list of zones.values()) {
    Promise.all(list.map((l) => loader.loadAsync(l.url).then((g) => bake(l, g)))).then((parts) => {
      const flat = parts.flat(), geo = mergeGeometries(flat);
      flat.forEach((p) => p.dispose());
      if (!geo) return;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = 'monumenti';
      scene.add(mesh);
    });
  }

  // Funivia Trapani–Erice: 10 piloni + 2 funi portanti in 1 mesh e 16 cabine rosse/argento animate in 1 InstancedMesh.
  const funivia = buildCableway(scene, level);
  const mura = buildMura(paved, seaY, level);
  mura.mesh.name = 'monumenti-mura';
  // il muro del carcere solo entro 1,2 km (THREE.LOD): da Fardella, a 2,5 km, era una draw call in più (100 in ?misura)
  const carcere = new THREE.LOD();
  carcere.position.set(CARCERE_IN[0], 0, CARCERE_IN[1]);
  mura.carcere.position.set(-CARCERE_IN[0], 0, -CARCERE_IN[1]);
  carcere.addLevel(mura.carcere, 0);
  carcere.addLevel(new THREE.Object3D(), 1200);
  mura.carcere.name = carcere.name = 'monumenti-carcere';
  scene.add(mura.mesh, carcere);
  for (const l of LANDMARKS) for (const [dx, dz, hx, hy, hz, a] of l.solid ?? []) {
    const c = Math.cos(l.yaw ?? 0), s = Math.sin(l.yaw ?? 0), x = l.x + dx * c + dz * s, z = l.z - dx * s + dz * c;
    mura.solid.push([x, Math.max(0, level(l.x, l.z)) + hy, z, hx, hy, hz, (l.yaw ?? 0) + a]);
  }
  return {
    update(dt: number) { funivia.update(dt); },
    /** Collisioni delle Mura di Tramontana e dei monumenti: [x, y, z, mezza larghezza, mezza altezza, mezza lunghezza, yaw]. */
    solid: mura.solid,
  };
}

// Mura di Tramontana (Trapani, costa nord): tracciato delle vie OSM barrier=city_wall 162153711 e 1243551700 (ODbL).
// Camminamento sopra, parapetto lato mare, piede nell'acqua; costruite verso il mare, staccate da strade e marciapiedi.
const MURA: [number, number][][] = [
  [[-2004.4, 210.7], [-1978.7, 207.7], [-1942.3, 204.6], [-1902.6, 198.8], [-1864.7, 191.4], [-1839.7, 185], [-1830, 182.1]],
  [[-1818.6, 240], [-1797.9, 265.9], [-1791.2, 274.2], [-1768.5, 288.1], [-1740.5, 301.2], [-1734.4, 314], [-1718.1, 317.1], [-1692.7, 321.3],
    [-1669.8, 325.6], [-1652.8, 325.8], [-1640, 325.1], [-1619.7, 322.7], [-1596, 313.3], [-1571.6, 312.4], [-1556.2, 306.4]],
];

// Muro di cinta della Caserma Giannettino su Corso Piersanti Mattarella e Via Montalto: bordo dell'area OSM
// landuse=military 80161282 (ODbL), intonaco beige a lesene ogni ~4,5 m come nel video dell'utente (ticket 35).
const CASERMA: [number, number][] = [[1629.1, -591.3], [1672.5, -290.5], [1553.5, -272.1], [1434.5, -255.1]];
const CASERMA_IN: [number, number] = [1420, -450]; // un punto dentro la caserma
// Casa Circondariale Pietro Cerulli: area OSM amenity=prison 243766050 (ODbL), semplificata a 2 m (ticket 67).
const CARCERE: [number, number][] = [[1545.7, -1822.3], [1535.6, -1877.9], [1532.1, -1877.1], [1529.4, -1889], [1524.3, -1887.9], [1496.1, -2013.9],
  [1728.7, -2064.3], [1800.1, -1734.3], [1730.5, -1719.1], [1719.1, -1721.9], [1716.4, -1715.9], [1571.5, -1684.1], [1542, -1814.1], [1546.7, -1816.9]];
const CARCERE_IN: [number, number] = [1650, -1880];
// Presidio Ospedaliero Sant'Antonio Abate: area OSM amenity=hospital 137082746 (ODbL), semplificata a 2 m.
const OSPEDALE: [number, number][] = [[2091.2, -1012.5], [2248.2, -1036.8], [2270.1, -902], [2168.2, -891.5], [2107.5, -888.6], [2100.3, -938.8],
  [2105, -943], [2099.4, -951.1], [2101.5, -966.6], [2097.5, -969.6]];
/** Ticket 67: edifici OSM dentro carcere e ospedale. city.ts li disegna come edifici pubblici (niente negozi né
 *  serrande) con le tinte del complesso al posto della palette del quartiere. */
// Cittadella della Salute (ex Ospedale Psichiatrico Provinciale, 1934): non è mappata come area in OSM. Il recinto è
// ricavato dalla piantina ASP Trapani (ruotata di 90°: Viale della Provincia a ovest con l'ingresso, Via Cesarò a sud con
// l'uscita, Via Vecchia Martogna a nord), stretto di 8 m dentro le strade. Padiglioni ocra come Palazzo Ulivo (foto Commons).
const CITTADELLA: [number, number][] = [[1899, -1194], [1892, -1236], [1872, -1366], [1848, -1516], [1832, -1618], [1833, -1660],
  [1865, -1693], [2065, -1712], [2170, -1234], [2055, -1215], [1989, -1203], [1938, -1195]];
export const ISTITUTI: { poly: [number, number][]; tinte: string[] }[] = [
  { poly: CARCERE, tinte: ['#b9ab8e', '#b1a387', '#c0b397', '#a99c82'] },
  { poly: OSPEDALE, tinte: ['#e8e5dc', '#e1ddd2', '#dde2dc', '#ece9e1'] },
  { poly: CITTADELLA, tinte: ['#d9bd92', '#dec59e', '#d3b689', '#e2cba6'] },
];
/** Ticket 48: il varco segreto sul muro lungo Corso Mattarella (a metà del terzo tratto). Il pezzo di muro più vicino
 *  è di un intonaco più fresco e senza lesena: in guida libera, chi ci va contro passa dentro (main.ts). */
export const CASERMA_VARCO = { x: (CASERMA[2][0] + CASERMA[3][0]) / 2, z: (CASERMA[2][1] + CASERMA[3][1]) / 2 };

function buildMura(paved: (x: number, z: number) => boolean, seaY: number, level: (x: number, z: number) => number) {
  const T = 4.5, TOP = 3.2, PAR = 4.3, PT = 0.6, foot = seaY - 1, SCARP = 1.4; // scarpa: il piede sporge verso il mare
  const pos: number[] = [], col: number[] = [], solid: [number, number, number, number, number, number, number][] = [];
  const cWall = new THREE.Color('#c7a978'), cTop = new THREE.Color('#b3a487'), cPar = new THREE.Color('#d6bd8f');
  const quad = (a: number[], b: number[], c: number[], d: number[], k: THREE.Color) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) col.push(k.r, k.g, k.b);
  };
  for (const line of MURA) {
    // normale verso il mare (nord, z minore) per vertice, media dei tratti vicini
    const n = line.map((_, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      return [dz / l, -dx / l];
    });
    if (n.reduce((s, v) => s + v[1], 0) > 0) for (const v of n) { v[0] = -v[0]; v[1] = -v[1]; }
    // bordo interno: almeno 1,5 m dalla linea OSM e fuori da carreggiate e marciapiedi per tutto lo spessore
    const inner = line.map(([x, z], i) => {
      let o = 1.5;
      while (o < 9 && [0, T / 2, T].some((t) => paved(x + n[i][0] * (o + t), z + n[i][1] * (o + t)))) o += 0.5;
      return o;
    });
    const P = (i: number, o: number, y: number) => [line[i][0] + n[i][0] * o, y, line[i][1] + n[i][1] * o];
    for (let i = 0; i + 1 < line.length; i++) {
      const a0 = inner[i], b0 = inner[i + 1], a1 = a0 + T, b1 = b0 + T;
      quad(P(i, a0, 0), P(i + 1, b0, 0), P(i + 1, b0, TOP), P(i, a0, TOP), cWall);                  // fronte verso la città
      quad(P(i, a0, TOP), P(i + 1, b0, TOP), P(i + 1, b1 - PT, TOP), P(i, a1 - PT, TOP), cTop);     // camminamento
      quad(P(i, a1 - PT, TOP), P(i + 1, b1 - PT, TOP), P(i + 1, b1 - PT, PAR), P(i, a1 - PT, PAR), cPar);
      quad(P(i, a1 - PT, PAR), P(i + 1, b1 - PT, PAR), P(i + 1, b1, PAR), P(i, a1, PAR), cPar);     // parapetto
      quad(P(i, a1, PAR), P(i + 1, b1, PAR), P(i + 1, b1 + SCARP, foot), P(i, a1 + SCARP, foot), cWall); // scarpa sul mare
      const [ax, , az] = P(i, (a0 + a1) / 2, 0), [bx, , bz] = P(i + 1, (b0 + b1) / 2, 0), len = Math.hypot(bx - ax, bz - az);
      solid.push([(ax + bx) / 2, (foot + PAR) / 2, (az + bz) / 2, T / 2, (PAR - foot) / 2, len / 2 + 0.3, Math.atan2(bx - ax, bz - az)]);
    }
    for (const [i, s] of [[0, 1], [line.length - 1, -1]]) { // testate
      const o0 = inner[i], o1 = o0 + T, f = s > 0 ? (a: number[], b: number[], c: number[], d: number[]) => quad(a, b, c, d, cWall) : (a: number[], b: number[], c: number[], d: number[]) => quad(d, c, b, a, cWall);
      f(P(i, o1 + SCARP, foot), P(i, o0, foot), P(i, o0, TOP), P(i, o1, PAR));
    }
  }
  // quadrilatero girato verso (dx, dy, dz): il materiale è a faccia singola
  const face = (a: number[], b: number[], c: number[], d: number[], k: THREE.Color, dx: number, dy: number, dz: number) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const dot = (e1[1] * e2[2] - e1[2] * e2[1]) * dx + (e1[2] * e2[0] - e1[0] * e2[2]) * dy + (e1[0] * e2[1] - e1[1] * e2[0]) * dz;
    if (dot >= 0) quad(a, b, c, d, k); else quad(d, c, b, a, k);
  };
  // parallelepipedo ruotato di yaw (asse locale u lungo (cos yaw, -sin yaw), come three): 4 pareti e, se serve, il tetto
  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw: number, k: THREE.Color, top = true) => {
    const ca = Math.cos(yaw), sa = Math.sin(yaw), P = (u: number, v: number, h: number) => [x + u * ca + v * sa, y + h, z - u * sa + v * ca];
    for (const [nu, nv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cu = nu * hx, cv = nv * hz, L = nu ? hz : hx;
      face(P(cu + nv * L, cv - nu * L, -hy), P(cu - nv * L, cv + nu * L, -hy), P(cu - nv * L, cv + nu * L, hy), P(cu + nv * L, cv - nu * L, hy),
        k, nu * ca + nv * sa, 0, -nu * sa + nv * ca);
    }
    if (top) face(P(-hx, -hz, hy), P(hx, -hz, hy), P(hx, hz, hy), P(-hx, hz, hy), k, 0, 1, 0);
  };
  { // muro della caserma: pezzi da ~4,5 m, ognuno con la sua lesena; varchi dove passa una strada
    const HT = 3.4, TW = 0.45, CAP = 0.14, LP = 0.5, LO = 0.12;
    const cVarco = new THREE.Color('#e6d9b8'), cIntonaco = new THREE.Color('#d6c6a0'), cLesena = new THREE.Color('#e0d2ae'), cCap = new THREE.Color('#bba783');
    for (let e = 0; e + 1 < CASERMA.length; e++) {
      const [ax, az] = CASERMA[e], [bx, bz] = CASERMA[e + 1], len = Math.hypot(bx - ax, bz - az);
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      let nx = -uz, nz = ux; // verso l'interno della caserma
      if ((CASERMA_IN[0] - ax) * nx + (CASERMA_IN[1] - az) * nz < 0) { nx = -nx; nz = -nz; }
      const n = Math.round(len / 4.5);
      for (let k = 0; k < n; k++) {
        const t0 = (k / n) * len, t1 = ((k + 1) / n) * len;
        const at = (t: number, o: number) => [ax + ux * t + nx * o, az + uz * t + nz * o];
        let o = 0.3; // dalla linea OSM verso l'interno finché il muro non tocca strada o marciapiede
        while (o <= 3 && [t0, (t0 + t1) / 2, t1].some((t) => [0, TW].some((d) => paved(...(at(t, o + d) as [number, number]))))) o += 0.25;
        if (o > 3) continue;
        const [x0, z0] = at(t0, o), [x1, z1] = at(t1, o), y0 = level(x0, z0) - 0.3, y1 = level(x1, z1) - 0.3;
        const varco = Math.hypot((x0 + x1) / 2 - CASERMA_VARCO.x, (z0 + z1) / 2 - CASERMA_VARCO.z) < 2.6;
        const P = (x: number, z: number, y: number, d: number) => [x + nx * d, y, z + nz * d];
        const wall = (d: number, h0: number, h1: number, c: THREE.Color, s: number) =>
          face(P(x0, z0, y0 + h0, d), P(x1, z1, y1 + h0, d), P(x1, z1, y1 + h1, d), P(x0, z0, y0 + h1, d), c, nx * s, 0, nz * s);
        wall(0, 0, HT, varco ? cVarco : cIntonaco, -1); // faccia sulla strada
        wall(TW, 0, HT, cIntonaco, 1);           // faccia interna
        wall(-0.07, HT, HT + CAP, cCap, -1);     // copertina
        wall(TW + 0.07, HT, HT + CAP, cCap, 1);
        face(P(x0, z0, y0 + HT + CAP, -0.07), P(x1, z1, y1 + HT + CAP, -0.07), P(x1, z1, y1 + HT + CAP, TW + 0.07), P(x0, z0, y0 + HT + CAP, TW + 0.07), cCap, 0, 1, 0);
        // lesena all'inizio del pezzo: sporge LO verso la strada (non sul varco)
        if (!varco) {
          const lx1 = x0 + ux * LP, lz1 = z0 + uz * LP, Q = (x: number, z: number, h: number, d: number) => [x + nx * d, y0 + h, z + nz * d];
          face(Q(x0, z0, 0, -LO), Q(lx1, lz1, 0, -LO), Q(lx1, lz1, HT, -LO), Q(x0, z0, HT, -LO), cLesena, -nx, 0, -nz);
          face(Q(x0, z0, 0, 0), Q(x0, z0, 0, -LO), Q(x0, z0, HT, -LO), Q(x0, z0, HT, 0), cLesena, -ux, 0, -uz);
          face(Q(lx1, lz1, 0, -LO), Q(lx1, lz1, 0, 0), Q(lx1, lz1, HT, 0), Q(lx1, lz1, HT, -LO), cLesena, ux, 0, uz);
        }
        solid.push([(x0 + x1) / 2 + nx * TW / 2, (y0 + y1) / 2 + HT / 2, (z0 + z1) / 2 + nz * TW / 2, TW / 2 + LO / 2, HT / 2 + 0.3, (t1 - t0) / 2, Math.atan2(ux, uz)]);
      }
    }
  }
  { // insegna dell'ospedale su Via Cosenza, all'ingresso: pannello bianco con la croce rossa verso la strada (ovest)
    let x = 2103.5;
    const z = -915;
    while (x < 2112 && paved(x, z)) x += 0.5;
    const y = level(x, z), cPalo = new THREE.Color('#8d949a'), cBianco = new THREE.Color('#f2f1ec'), cRosso = new THREE.Color('#c8262c');
    for (const dz of [-1.3, 1.3]) box(x, y + 1.4, z + dz, 0.06, 1.4, 0.06, 0, cPalo);
    box(x, y + 3.2, z, 0.08, 0.75, 1.7, 0, cBianco);
    box(x - 0.1, y + 3.2, z, 0.03, 0.55, 0.16, 0, cRosso);
    box(x - 0.1, y + 3.2, z, 0.03, 0.16, 0.55, 0, cRosso);
    solid.push([x, y + 2, z, 0.1, 2, 1.7, 0]);
  }
  // da qui in poi (muro del carcere) una mesh a parte: nella stessa delle Mura, che si vede da tutta la città, costava
  // ~8k triangoli in più anche a Villa Margherita (ombre comprese)
  const split = pos.length;
  { // Ticket 67: muro di cinta del carcere (6,5 m, cemento grigio-ocra) con garitte negli angoli; varchi sulle strade
    const HT = 6.5, TW = 0.6, cMuro = new THREE.Color('#b4a78c'), cCap = new THREE.Color('#968a72'), cGar = new THREE.Color('#c2b59a');
    const cTetto = new THREE.Color('#7d7466'), cVetro = new THREE.Color('#2a3238');
    const n = CARCERE.length;
    for (let e = 0; e < n; e++) {
      const [ax, az] = CARCERE[e], [bx, bz] = CARCERE[(e + 1) % n], len = Math.hypot(bx - ax, bz - az);
      if (len < 1) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len, yaw = Math.atan2(-uz, ux);
      let nx = -uz, nz = ux; // verso l'interno
      if ((CARCERE_IN[0] - ax) * nx + (CARCERE_IN[1] - az) * nz < 0) { nx = -nx; nz = -nz; }
      const pieces = Math.max(1, Math.round(len / 6));
      for (let k = 0; k < pieces; k++) {
        const t0 = (k / pieces) * len, t1 = ((k + 1) / pieces) * len, at = (t: number, o: number): [number, number] => [ax + ux * t + nx * o, az + uz * t + nz * o];
        let o = 0.4;
        while (o <= 3 && [t0, (t0 + t1) / 2, t1].some((t) => [0, TW].some((d) => paved(...at(t, o + d))))) o += 0.25;
        if (o > 3) continue; // varco: lì passa una strada
        const [x, z] = at((t0 + t1) / 2, o + TW / 2), y = Math.min(level(...at(t0, o)), level(...at(t1, o))) - 0.4;
        box(x, y + HT / 2 + 0.2, z, (t1 - t0) / 2 + 0.05, HT / 2 + 0.2, TW / 2, yaw, cMuro, false);
        box(x, y + HT + 0.5, z, (t1 - t0) / 2 + 0.05, 0.12, TW / 2 + 0.08, yaw, cCap);
        solid.push([x, y + HT / 2 + 0.2, z, TW / 2, HT / 2 + 0.2, (t1 - t0) / 2, Math.atan2(ux, uz)]);
      }
      // garitta sull'angolo (dove il muro gira di più di 35 gradi): fusto, cabina vetrata, tetto piano
      const [px, pz] = CARCERE[(e + n - 1) % n], ang = Math.abs(Math.atan2(ux * (az - pz) - uz * (ax - px), ux * (ax - px) + uz * (az - pz)));
      if (ang > 0.6 && !paved(ax + nx * 1.8, az + nz * 1.8)) {
        const gx = ax + nx * 1.6, gz = az + nz * 1.6, gy = level(gx, gz) - 0.4;
        box(gx, gy + 4.5, gz, 1.3, 4.5, 1.3, yaw, cGar);
        box(gx, gy + 10, gz, 1.6, 1.0, 1.6, yaw, cVetro, false);
        box(gx, gy + 11.15, gz, 1.9, 0.15, 1.9, yaw, cTetto);
        solid.push([gx, gy + 5.5, gz, 1.3, 5.5, 1.3, yaw]);
      }
    }
  }
  const mat = stoneLandmarkMaterial(undefined, 0.9, seaY);
  const meshOf = (a: number, b: number) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos.slice(a, b), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col.slice(a, b), 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  return { mesh: meshOf(0, split), carcere: meshOf(split, pos.length), solid };
}

function buildCableway(scene: THREE.Scene, level: (x: number, z: number) => number) {
  const [x0, z0] = FUNIVIA_VALLE, [x1, z1] = FUNIVIA_MONTE;
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1;
  const ux = dx / L, uz = dz / L;
  const rx = -uz, rz = ux; // perpendicolare alla linea (corsia salita / discesa)
  const yaw = Math.atan2(dx, dz);

  // Campiona i nodi dei piloni lungo la retta della funivia (stazione valle + 10 piloni + stazione monte)
  const PYLONS = 10;
  const nodes: { x: number; z: number; yGround: number; yCable: number; t: number }[] = [];
  for (let i = 0; i <= PYLONS + 1; i++) {
    const t = i / (PYLONS + 1);
    const x = x0 + dx * t, z = z0 + dz * t;
    const yg = level(x, z);
    const pylonH = i === 0 || i === PYLONS + 1 ? 5.2 : 20 + Math.sin(t * Math.PI) * 10;
    nodes.push({ x, z, yGround: yg, yCable: yg + pylonH, t });
  }
  // Rendi monotona/morbida la quota della fune così non scende mai sotto il profilo del monte tra un pilone e l'altro
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < nodes.length - 1; i++) {
      const avg = (nodes[i - 1].yCable + nodes[i + 1].yCable) * 0.5;
      if (nodes[i].yCable < avg) nodes[i].yCable = avg;
    }
  }

  // 1) Piloni a traliccio + 2 funi portanti uniti in UNA SOLA mesh (+1 draw call lungo la salita)
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const ni = g.index ? g.toNonIndexed() : g;
    if (ni !== g) g.dispose();
    const c = new THREE.Color(hex), n = ni.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    ni.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    ni.deleteAttribute('uv');
    ni.computeVertexNormals();
    return ni;
  };

  for (let i = 1; i <= PYLONS; i++) {
    const n = nodes[i], h = Math.max(8, n.yCable - n.yGround);
    const mast = new THREE.CylinderGeometry(0.45, 0.95, h + 2, 5).translate(n.x, n.yGround + h * 0.5 - 1, n.z);
    const arm = new THREE.BoxGeometry(7.2, 0.7, 0.8).rotateY(yaw).translate(n.x, n.yCable, n.z);
    parts.push(paint(mast, '#6e767d'), paint(arm, '#5a6268'));
  }

  // Due funi portanti (nastri triangolati sottili, leggibili contro il cielo, 0 draw call extra)
  const cablePos: number[] = [], cableCol: number[] = [];
  const cc = new THREE.Color('#252a30');
  for (const side of [-3.0, 3.0]) {
    for (let i = 0; i + 1 < nodes.length; i++) {
      const a = nodes[i], b = nodes[i + 1];
      const ax = a.x + rx * side, az = a.z + rz * side, ay = a.yCable;
      const bx = b.x + rx * side, bz = b.z + rz * side, by = b.yCable;
      const w = 0.09;
      cablePos.push(
        ax - rx * w, ay, az - rz * w, bx - rx * w, by, bz - rz * w, bx + rx * w, by, bz + rz * w,
        ax - rx * w, ay, az - rz * w, bx + rx * w, by, bz + rz * w, ax + rx * w, ay, az + rz * w,
      );
      for (let k = 0; k < 6; k++) cableCol.push(cc.r, cc.g, cc.b);
    }
  }
  const cableGeo = new THREE.BufferGeometry();
  cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePos, 3));
  cableGeo.setAttribute('color', new THREE.Float32BufferAttribute(cableCol, 3));
  cableGeo.computeVertexNormals();
  parts.push(cableGeo);

  const infraMesh = new THREE.Mesh(
    mergeGeometries(parts)!,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45, side: THREE.DoubleSide }),
  );
  parts.forEach((p) => p.dispose());
  infraMesh.name = 'funivia';
  scene.add(infraMesh);

  // 2) 16 cabine rosse/argento animate in 1 solo InstancedMesh (+1 draw call)
  const hanger = paint(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 4).translate(0, -1.1, 0), '#3b4248');
  const body = paint(new THREE.BoxGeometry(2.1, 1.5, 2.5).translate(0, -2.9, 0), '#d6362c');
  const glass = paint(new THREE.BoxGeometry(2.18, 0.72, 2.1).translate(0, -2.65, 0), '#254254');
  const roof = paint(new THREE.BoxGeometry(2.2, 0.25, 2.6).translate(0, -2.05, 0), '#e8e4da');
  const cabinGeo = mergeGeometries([hanger, body, glass, roof])!;
  [hanger, body, glass, roof].forEach((g) => g.dispose());

  const CABINS = 16;
  const cabins = new THREE.InstancedMesh(
    cabinGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25 }),
    CABINS,
  );
  cabins.frustumCulled = false;
  cabins.name = 'funivia-cabine';
  scene.add(cabins);

  const sampleCable = (t: number) => {
    const f = Math.max(0, Math.min(0.9999, t)) * (nodes.length - 1);
    const i = Math.floor(f), u = f - i;
    const a = nodes[i], b = nodes[i + 1];
    // Leggera freccia di catenaria (2,4 m al centro della campata)
    const sag = 4 * u * (1 - u) * 2.4;
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.yCable + (b.yCable - a.yCable) * u - sag };
  };

  let phase = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const p3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

  const update = (dt: number) => {
    phase = (phase + dt * 0.008) % 1; // ~2 min per salire tutta la linea (~6 m/s reali)
    const half = CABINS / 2;
    for (let i = 0; i < CABINS; i++) {
      const up = i < half;
      const baseT = ((i % half) / half + phase) % 1;
      const t = up ? baseT : 1 - baseT;
      const side = up ? -3.0 : 3.0;
      const pt = sampleCable(t);
      p3.set(pt.x + rx * side, pt.y, pt.z + rz * side);
      cabins.setMatrixAt(i, m4.compose(p3, q, one));
    }
    cabins.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { update };
}

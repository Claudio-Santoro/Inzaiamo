// Scarica da Overpass strade, edifici, alberi, costa e spiagge di Trapani (penisola: Via Fardella, centro storico,
// lungomare e porto) e li salva in metri locali con origine su Via Fardella.
// Uso: npm run osm   — dati © OpenStreetMap contributors, licenza ODbL (attribuzione nel gioco e nel README).
import { writeFileSync } from 'node:fs';

const [S, W, N, E] = [38.0060, 12.4920, 38.0300, 12.5480]; // penisola di Trapani fino a Villa Rosina
const ORIGIN = { lat: 38.0193, lon: 12.5250 }; // centro circa di Via Fardella = (0,0) nel gioco
const DRIVABLE = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian'; // le pedonali del centro si guidano, come in Burnout

const query = `[out:json][timeout:90];
(way["highway"~"^(${DRIVABLE})$"]["area"!="yes"](${S},${W},${N},${E});
 way["building"](${S},${W},${N},${E});
 node["natural"="tree"](${S},${W},${N},${E});
 way["natural"="tree_row"](${S},${W},${N},${E}););
out geom tags;`;

// Overpass pubblico a volte è pieno (502/504): si riprova con attesa crescente.
async function overpass(q) {
  for (let wait = 5; ; wait *= 2) {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'User-Agent': 'inzaiamo-dev/0.1' },
      body: new URLSearchParams({ data: q }),
    });
    if (res.ok) return (await res.json()).elements;
    if (![429, 502, 503, 504].includes(res.status) || wait > 80) throw new Error(`Overpass ${res.status}: ${await res.text()}`);
    console.log(`Overpass ${res.status}, riprovo tra ${wait} s`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}
const elements = await overpass(query);

// ponytail: proiezione equirettangolare locale, errore trascurabile su ~2 km. Per città intere → UTM.
const mLat = 111320, mLon = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const toXZ = (p) => [+((p.lon - ORIGIN.lon) * mLon).toFixed(1), +(-(p.lat - ORIGIN.lat) * mLat).toFixed(1)];

// Quasi nessun edificio di Trapani ha altezza o piani in OSM. Stima: tipo, superficie e zona. Il centro storico (a ovest
// di Via XXX Gennaio, x < -1000) ha palazzi di 2-4 piani; la città nuova (Fardella e viali) palazzine del dopoguerra
// di 4-8 piani sui lotti grandi. Il caso è fisso per edificio (dall'id OSM), così i dati non cambiano a ogni download.
function guessHeight(kind, pts, id) {
  const r = ((id * 2654435761) >>> 0) / 4294967296;
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  a = Math.abs(a) / 2;
  const old = pts[0][0] < -1000;
  let lv;
  if (/^(garage|garages|shed|roof|hut|kiosk|carport|service|toilets|container)$/.test(kind)) lv = 1;
  else if (/^(church|cathedral|chapel)$/.test(kind)) return 15 + r * 6;
  else if (/^(house|detached|semidetached_house|terrace|bungalow)$/.test(kind)) lv = 1 + Math.round(r * 1.4);
  else if (a < 80) lv = 2 + Math.round(r);
  else if (a < 250) lv = 3 + Math.round(r * (old ? 1 : 2));
  else if (old) lv = 3 + Math.round(r * 1.6);
  else lv = (a < 700 ? 4 : 5) + Math.round(r * 3);
  return lv * 3.2 + 0.6; // + parapetto della terrazza
}

const WIDTH = { primary: 12, secondary: 11, tertiary: 9, unclassified: 7, residential: 7, living_street: 5, service: 4, pedestrian: 6 };
const roads = [], buildings = [], trees = [], rows = [];
for (const el of elements) {
  if (el.type === 'node') { trees.push(toXZ(el)); continue; }
  if (!el.geometry) continue;
  const pts = el.geometry.map(toXZ);
  const t = el.tags ?? {};
  if (t.natural === 'tree_row') rows.push(pts);
  else if (t.highway) {
    const one = t.oneway === 'yes' || t.oneway === '1' ? 1 : t.oneway === '-1' ? -1 : 0; // senso unico (-1: contro il disegno)
    roads.push({ name: t.name ?? '', w: +t.width || WIDTH[t.highway] || 7, pts: one === -1 ? pts.reverse() : pts, ...(one ? { oneway: 1 } : {}) });
  } else {
    const h = +t.height || (+t['building:levels'] ? +t['building:levels'] * 3.2 + 0.6 : guessHeight(t.building, pts, el.id));
    buildings.push({ h: +h.toFixed(1), pts: pts.slice(0, -1) }); // OSM chiude il poligono ripetendo il primo punto
  }
}

// Filari: un albero ogni 8 m lungo la linea, saltando quelli già mappati come singoli alberi (entro 3 m).
for (const pts of rows) for (let i = 1; i < pts.length; i++) {
  const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 8));
  for (let k = i === 1 ? 0 : 1; k <= n; k++) {
    const p = [+(ax + ((bx - ax) * k) / n).toFixed(1), +(az + ((bz - az) * k) / n).toFixed(1)];
    if (!trees.some(([x, z]) => Math.hypot(x - p[0], z - p[1]) < 3)) trees.push(p);
  }
}

// Costa: le vie natural=coastline hanno la terra a sinistra. Le aperte si concatenano (fine = inizio della successiva)
// e la terraferma si chiude con due punti lontani verso est, dove a Trapani non c'è mare; le chiuse sono isolotti.
// Riquadro più ampio di quello delle strade, così il mare si vede fino all'orizzonte.
const coast = await overpass(`[out:json][timeout:90];way["natural"="coastline"](38.000,12.48,38.04,12.57);out geom;`);
// Spiagge (sabbia): poligoni sulla terraferma, a filo della costa.
const beach = (await overpass(`[out:json][timeout:90];way["natural"="beach"]["surface"!~"rock|stone|pebbles"](38.000,12.48,38.04,12.57);out geom;`))
  .filter((w) => w.nodes[0] === w.nodes.at(-1)).map((w) => w.geometry.map(toXZ).slice(0, -1));
const land = [], open = coast.filter((w) => w.nodes[0] !== w.nodes.at(-1));
for (const w of coast) if (w.nodes[0] === w.nodes.at(-1)) land.push(w.geometry.map(toXZ).slice(0, -1));
const chain = [open.find((w) => !open.some((v) => v.nodes.at(-1) === w.nodes[0]))];
while (chain.length < open.length) chain.push(open.find((w) => w.nodes[0] === chain.at(-1).nodes.at(-1)));
const shore = chain.flatMap((w, i) => (i ? w.geometry.slice(1) : w.geometry)).map(toXZ);
const [first, last] = [shore[0], shore.at(-1)];
land.push([...shore, [8000, last[1]], [8000, first[1]]]);

const out = { attribution: '© OpenStreetMap contributors (ODbL)', origin: ORIGIN, roads, buildings, trees, land, beach };
writeFileSync(new URL('../public/data/fardella.json', import.meta.url), JSON.stringify(out));
console.log(`strade ${roads.length}, edifici ${buildings.length}, alberi ${trees.length}, terre ${land.length} (costa ${shore.length} punti), spiagge ${beach.length}`);

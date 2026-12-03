// Scarica da Overpass strade, edifici, alberi, costa e spiagge di Trapani (penisola: Via Fardella, centro storico,
// lungomare e porto), di Casa Santa e del monte fino a Erice, e li salva in metri locali con origine su Via Fardella.
// Uso: npm run osm   — dati © OpenStreetMap contributors, licenza ODbL (attribuzione nel gioco e nel README).
import { writeFileSync } from 'node:fs';

const [S, W, N, E] = [38.0060, 12.4920, 38.0480, 12.6060]; // penisola di Trapani, Casa Santa, salita e borgo di Erice
const ORIGIN = { lat: 38.0193, lon: 12.5250 }; // centro circa di Via Fardella = (0,0) nel gioco
const ERICE_X = 4200; // a est di qui: borgo di Erice e case sul monte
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
  const old = pts[0][0] < -1000 || pts[0][0] > ERICE_X; // centro storico e borgo medievale di Erice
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
// Ci devono stare due auto, una per corsia: almeno 7 m. I vicoli allargati (alley) pesano di più nei percorsi di gara.
const MIN_W = 7, SIDE = 2;
const roads = [], buildings = [], trees = [], rows = [];
for (const el of elements) {
  if (el.type === 'node') { trees.push(toXZ(el)); continue; }
  if (!el.geometry) continue;
  const pts = el.geometry.map(toXZ);
  const t = el.tags ?? {};
  if (t.natural === 'tree_row') rows.push(pts);
  else if (t.highway) {
    const one = t.oneway === 'yes' || t.oneway === '1' ? 1 : t.oneway === '-1' ? -1 : 0; // senso unico (-1: contro il disegno)
    const w0 = +t.width || WIDTH[t.highway] || 7;
    roads.push({ name: t.name ?? '', w: Math.max(MIN_W, w0), pts: one === -1 ? pts.reverse() : pts, ...(one ? { oneway: 1 } : {}), ...(w0 < MIN_W ? { alley: 1 } : {}) });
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

// Una strada spezzata in più way OSM (cambi di limite, ponti, linee del bus) torna un pezzo solo, dove due pezzi con
// stesso nome, larghezza e senso unico si toccano in un punto in cui non arriva altro: le strade in salita si levigano
// e si costruiscono per pezzo, e una giunzione finta lascerebbe uno spigolo o un buco.
{
  const k = (p) => p[0] + ',' + p[1];
  let merged = 0;
  for (let again = true; again; ) {
    again = false;
    const uses = new Map();
    for (const r of roads) for (const p of r.pts) uses.set(k(p), (uses.get(k(p)) ?? 0) + 1);
    for (let a = 0; a < roads.length && !again; a++) for (let b = 0; b < roads.length && !again; b++) {
      const A = roads[a], B = roads[b];
      if (a === b || A.name !== B.name || A.w !== B.w || !A.oneway !== !B.oneway || !A.alley !== !B.alley) continue;
      const end = k(A.pts.at(-1));
      if (uses.get(end) !== 2) continue;
      let pts = null;
      if (k(B.pts[0]) === end) pts = B.pts;
      else if (!A.oneway && k(B.pts.at(-1)) === end) pts = [...B.pts].reverse();
      if (!pts || k(pts.at(-1)) === k(A.pts[0])) continue; // un anello chiuso resta com'è
      A.pts = A.pts.concat(pts.slice(1)); roads.splice(b, 1); merged++; again = true;
    }
  }
  console.log(`strade unite: ${merged}`);
}

// Le facciate che invadono carreggiata e marciapiede (vicoli allargati, mappature imprecise) arretrano fino al bordo
// del marciapiede; gli edifici che si riducono a poco spariscono, e così gli alberi in mezzo alla strada.
// ponytail: spinta vertice per vertice, due passate; poligoni storti se una strada attraversa un edificio (archi, androni).
{
  const CELL = 25, grid = new Map();
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], c = r.w / 2 + SIDE;
    for (let cx = Math.floor((Math.min(a[0], b[0]) - c) / CELL); cx <= Math.floor((Math.max(a[0], b[0]) + c) / CELL); cx++)
      for (let cz = Math.floor((Math.min(a[1], b[1]) - c) / CELL); cz <= Math.floor((Math.max(a[1], b[1]) + c) / CELL); cz++)
        (grid.get(cx + ',' + cz) ?? grid.set(cx + ',' + cz, []).get(cx + ',' + cz)).push([a, b, c, r.w / 2]);
  }
  const near = ([x, z]) => grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? [];
  const area = (pts) => { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]; return Math.abs(s) / 2; };
  const push = (p) => {
    for (const [a, b, c] of near(p)) {
      const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2));
      const qx = a[0] + dx * t, qz = a[1] + dz * t, d = Math.hypot(p[0] - qx, p[1] - qz);
      if (d < c && d > 1e-3) { p[0] = +(qx + ((p[0] - qx) / d) * c).toFixed(1); p[1] = +(qz + ((p[1] - qz) / d) * c).toFixed(1); }
    }
  };
  let moved = 0, dropped = 0;
  for (let i = buildings.length - 1; i >= 0; i--) {
    const b = buildings[i], a0 = area(b.pts), before = JSON.stringify(b.pts);
    for (let k = 0; k < 2; k++) b.pts.forEach(push);
    if (JSON.stringify(b.pts) !== before) moved++;
    if (area(b.pts) < Math.max(15, a0 * 0.4)) { buildings.splice(i, 1); dropped++; }
  }
  const before = trees.length;
  for (let i = trees.length - 1; i >= 0; i--) {
    const p = trees[i];
    if (near(p).some(([a, b, , hw]) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t) < hw - 0.2; })) trees.splice(i, 1);
  }
  console.log(`facciate arretrate: ${moved} edifici, ${dropped} tolti; alberi in strada tolti: ${before - trees.length}`);
}

// Costa: le vie natural=coastline hanno la terra a sinistra. Le aperte si concatenano (fine = inizio della successiva)
// e la terraferma si chiude con due punti lontani verso est, dove a Trapani non c'è mare; le chiuse sono isolotti.
// Riquadro più ampio di quello delle strade, così il mare si vede fino all'orizzonte.
const COAST = '38.000,12.48,38.075,12.66'; // fino alla costa nord sotto Erice
const coast = await overpass(`[out:json][timeout:90];way["natural"="coastline"](${COAST});out geom;`);
// Spiagge (sabbia): poligoni sulla terraferma, a filo della costa.
const beach = (await overpass(`[out:json][timeout:90];way["natural"="beach"]["surface"!~"rock|stone|pebbles"](${COAST});out geom;`))
  .filter((w) => w.nodes[0] === w.nodes.at(-1)).map((w) => w.geometry.map(toXZ).slice(0, -1));
const land = [], open = coast.filter((w) => w.nodes[0] !== w.nodes.at(-1));
for (const w of coast) if (w.nodes[0] === w.nodes.at(-1)) land.push(w.geometry.map(toXZ).slice(0, -1));
const chain = [open.find((w) => !open.some((v) => v.nodes.at(-1) === w.nodes[0]))];
while (chain.length < open.length) chain.push(open.find((w) => w.nodes[0] === chain.at(-1).nodes.at(-1)));
const shore = chain.flatMap((w, i) => (i ? w.geometry.slice(1) : w.geometry)).map(toXZ);
const [first, last] = [shore[0], shore.at(-1)];
land.push([...shore, [14000, last[1]], [14000, first[1]]]); // chiusura lontano a est, dove non c'è mare

const out = { attribution: '© OpenStreetMap contributors (ODbL)', origin: ORIGIN, roads, buildings, trees, land, beach };
writeFileSync(new URL('../public/data/fardella.json', import.meta.url), JSON.stringify(out));
console.log(`strade ${roads.length}, edifici ${buildings.length}, alberi ${trees.length}, terre ${land.length} (costa ${shore.length} punti), spiagge ${beach.length}`);

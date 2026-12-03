// Scarica da Overpass strade ed edifici attorno a Via Fardella (Trapani) e li salva in metri locali.
// Uso: npm run osm   — dati © OpenStreetMap contributors, licenza ODbL (attribuzione nel gioco e nel README).
import { writeFileSync } from 'node:fs';

const [S, W, N, E] = [38.0150, 12.5160, 38.0240, 12.5345]; // bbox Via Fardella + viali
const ORIGIN = { lat: 38.0193, lon: 12.5250 }; // centro circa di Via Fardella = (0,0) nel gioco
const DRIVABLE = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service';

const query = `[out:json][timeout:90];
(way["highway"~"^(${DRIVABLE})$"](${S},${W},${N},${E});
 way["building"](${S},${W},${N},${E});
 node["natural"="tree"](${S},${W},${N},${E});
 way["natural"="tree_row"](${S},${W},${N},${E}););
out geom tags;`;

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'User-Agent': 'inzaiamo-dev/0.1' },
  body: new URLSearchParams({ data: query }),
});
if (!res.ok) throw new Error(`Overpass ${res.status}: ${await res.text()}`);
const { elements } = await res.json();

// ponytail: proiezione equirettangolare locale, errore trascurabile su ~2 km. Per città intere → UTM.
const mLat = 111320, mLon = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const toXZ = (p) => [+((p.lon - ORIGIN.lon) * mLon).toFixed(1), +(-(p.lat - ORIGIN.lat) * mLat).toFixed(1)];

const WIDTH = { primary: 12, secondary: 11, tertiary: 9, unclassified: 7, residential: 7, living_street: 5, service: 4 };
const roads = [], buildings = [], trees = [], rows = [];
for (const el of elements) {
  if (el.type === 'node') { trees.push(toXZ(el)); continue; }
  if (!el.geometry) continue;
  const pts = el.geometry.map(toXZ);
  const t = el.tags ?? {};
  if (t.natural === 'tree_row') rows.push(pts);
  else if (t.highway) {
    roads.push({ name: t.name ?? '', w: +t.width || WIDTH[t.highway] || 7, pts });
  } else {
    const h = +t.height || (+t['building:levels'] || 3) * 3.2;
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

const out = { attribution: '© OpenStreetMap contributors (ODbL)', origin: ORIGIN, roads, buildings, trees };
writeFileSync(new URL('../public/data/fardella.json', import.meta.url), JSON.stringify(out));
console.log(`strade ${roads.length}, edifici ${buildings.length}, alberi ${trees.length}`);

// Scarica da Overpass strade, edifici, POI, semafori, fermate bus, moli, muretti, verde urbano, alberi, costa e spiagge
// di Trapani (Via Fardella, centro storico, Villa Margherita, lungomare, porto), Casa Santa e Monte Erice.
// Uso:
//   npm run osm                — scarico completo da Overpass (poi riapplicare scripts/build-edifici-lidar.mjs e npm run salita)
//   node scripts/fetch-osm.mjs --enrich — arricchisce public/data/fardella.json in place preservando geometria strade/edifici,
//                                         altezze LiDAR MASE e compatibilità bit-a-bit con public/data/salita.bin.
//   node scripts/fetch-osm.mjs --places — arricchisce in place con benzinai (fuels), campetti (pitches) e Villa Margherita/Pepoli (ticket 66).
// Dati © OpenStreetMap contributors, licenza ODbL (attribuzione sempre visibile nel gioco e nel README).
import { readFileSync, writeFileSync } from 'node:fs';

const ENRICH = process.argv.includes('--enrich');
const GREENS_ONLY = process.argv.includes('--greens');
const PLACES_ONLY = process.argv.includes('--places');
const DATA_URL = new URL('../public/data/fardella.json', import.meta.url);

const [S, W, N, E] = [38.0060, 12.4920, 38.0480, 12.6060]; // penisola di Trapani, Casa Santa, salita e borgo di Erice
const ORIGIN = { lat: 38.0193, lon: 12.5250 }; // centro circa di Via Fardella = (0,0) nel gioco
const ERICE_X = 4200; // a est di qui: borgo di Erice e case sul monte
const DRIVABLE = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian';
const AMENITY_POI = 'cafe|restaurant|bar|pub|fast_food|ice_cream|pharmacy|bank|post_office|fuel|cinema|theatre|marketplace';

const mLat = 111320, mLon = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const toXZ = (p) => [+((p.lon - ORIGIN.lon) * mLon).toFixed(1), +(-(p.lat - ORIGIN.lat) * mLat).toFixed(1)];

// Overpass pubblico a volte è pieno (429/502/504): si riprova con attesa crescente.
async function overpass(q) {
  for (let wait = 5; ; wait *= 2) {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'User-Agent': 'inzaiamo-dev/0.2' },
      body: new URLSearchParams({ data: q }),
    });
    if (res.ok) return (await res.json()).elements;
    if (![429, 502, 503, 504].includes(res.status) || wait > 80) throw new Error(`Overpass ${res.status}: ${await res.text()}`);
    console.log(`Overpass ${res.status}, riprovo tra ${wait} s`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}

// --- Classificatori compatti per i tag OSM ---

function surfaceCode(surf) {
  if (!surf) return undefined;
  const s = surf.toLowerCase();
  if (/cobblestone|unhewn_cobblestone/.test(s)) return 'c';
  if (/paving_stones|sett|stone|flagstone|bricks/.test(s)) return 'p';
  return undefined;
}

function buildingKind(t) {
  if (t.historic && t.historic !== 'no') return 't';
  const b = (t.building || '').toLowerCase();
  if (/^(church|cathedral|chapel|basilica|monastery|shrine)$/.test(b) || t.amenity === 'place_of_worship') return 'h';
  if (/^(commercial|retail|supermarket|kiosk|hotel)$/.test(b)) return 'c';
  if (/^(industrial|warehouse|manufacture|hangar|service)$/.test(b)) return 'i';
  if (/^(civic|public|school|university|college|hospital|government|townhall|train_station|transportation|museum)$/.test(b)) return 'v';
  if (/^(house|detached|semidetached_house|terrace|villa|bungalow)$/.test(b)) return 'd';
  if (/^(apartments|residential)$/.test(b)) return 'r';
  return undefined;
}

function roofCode(t) {
  const r = (t['roof:shape'] || '').toLowerCase();
  if (/gabled|hipped|pitched|pyramidal|half-hipped|gambrel|mansard|dome/.test(r)) return 'p';
  if (r === 'flat') return 'f';
  return undefined;
}

const CSS_COLORS = {
  white: '#f0ece2', beige: '#dfd3bc', cream: '#efe5cc', yellow: '#e5cd88', ochre: '#d2aa68',
  orange: '#d89b6a', pink: '#ddb5a5', red: '#ba6c58', brown: '#9e7c62', grey: '#b8b5ae', gray: '#b8b5ae',
};
function buildingColour(t) {
  const raw = (t['building:colour'] || t.colour || '').trim().toLowerCase();
  if (!raw) return undefined;
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
  if (/^#[0-9a-f]{3}$/.test(raw)) return '#' + raw[1] + raw[1] + raw[2] + raw[2] + raw[3] + raw[3];
  return CSS_COLORS[raw];
}

function poiCategory(t) {
  const am = (t.amenity || '').toLowerCase();
  const sh = (t.shop || '').toLowerCase();
  if (am === 'pharmacy' || sh === 'chemist') return 'f';
  if (/^(cafe|bar|pub|ice_cream|fast_food)$/.test(am) || /^(coffee|tea|beverages)$/.test(sh)) return 'b';
  if (/^(restaurant|pizzeria)$/.test(am)) return 'r';
  if (/^(bakery|pastry|supermarket|convenience|butcher|greengrocer|deli|seafood|cheese|confectionery|pasta|wine|alcohol)$/.test(sh) || am === 'marketplace') return 'a';
  if (/^(clothes|shoes|jewelry|boutique|optician|beauty|hairdresser|gift|books|fashion|bag|leather|perfumery|cosmetics|watches|florist|art|antiques)$/.test(sh)) return 'w';
  if (/^(bank|post_office)$/.test(am) || /^(travel_agency|estate_agent|insurance|telecommunication|mobile_phone|copyshop)$/.test(sh) || t.office) return 'o';
  if (sh || am === 'fuel') return 'g';
  return undefined;
}

function treeKind(t) {
  const sp = `${t.species || ''} ${t.genus || ''} ${t['species:en'] || ''} ${t['species:it'] || ''} ${t.taxon || ''}`.toLowerCase();
  const lt = (t.leaf_type || '').toLowerCase();
  if (/phoenix|washingtonia|palm|arecaceae|chamaerops|syagrus/.test(sp) || lt === 'palm') return 'p';
  if (/ficus/.test(sp)) return 'f';
  if (/pinus|pino|pine/.test(sp)) return 'n';
  if (/cupressus|cipress|cypress/.test(sp)) return 'c';
  if (/olea|uliv|oliv|citrus|limon|aranc/.test(sp)) return 'o';
  if (lt === 'needleleaved') return 'n';
  if (lt === 'broadleaved') return 'b';
  return '_';
}

function greenKind(t) {
  if (t.leisure === 'park' || t.leisure === 'garden') return 'p';
  if (t.landuse === 'forest' || t.natural === 'wood') return 'f';
  if (t.landuse === 'orchard' || t.landuse === 'vineyard') return 'o';
  if (t.landuse === 'grass' || t.landuse === 'meadow' || t.landuse === 'village_green' || t.landuse === 'recreation_ground') return 'g';
  return undefined;
}

// Semplificazione leggera (distanza minima tra vertici) per non gonfiare JSON su muretti/parchi.
function simplifyPts(pts, minStep = 2.0, closed = false) {
  if (pts.length <= (closed ? 4 : 2)) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = out[out.length - 1], cur = pts[i];
    if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) >= minStep || (!closed && i === pts.length - 1)) out.push(cur);
  }
  return out;
}

function polyArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return Math.abs(a) / 2;
}

function centroid(pts) {
  let sx = 0, sz = 0;
  for (const [x, z] of pts) { sx += x; sz += z; }
  return [sx / pts.length, sz / pts.length];
}

function inPoly([x, z], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function guessHeight(kind, pts, id) {
  const r = ((id * 2654435761) >>> 0) / 4294967296;
  const a = polyArea(pts);
  const old = pts[0][0] < -1000 || pts[0][0] > ERICE_X;
  let lv;
  if (/^(garage|garages|shed|roof|hut|kiosk|carport|service|toilets|container)$/.test(kind)) lv = 1;
  else if (/^(church|cathedral|chapel)$/.test(kind)) return 15 + r * 6;
  else if (/^(house|detached|semidetached_house|terrace|bungalow)$/.test(kind)) lv = 1 + Math.round(r * 1.4);
  else if (a < 80) lv = 2 + Math.round(r);
  else if (a < 250) lv = 3 + Math.round(r * (old ? 1 : 2));
  else if (old) lv = 3 + Math.round(r * 1.6);
  else lv = (a < 700 ? 4 : 5) + Math.round(r * 3);
  return lv * 3.2 + 0.6;
}

// Deduplica punti entro `r` metri.
function dedupPoints(pts, r = 3) {
  const out = [];
  for (const p of pts) {
    if (!out.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < r)) out.push(p);
  }
  return out;
}

// Query 1: strade, edifici, alberi, filari (in ENRICH scarichiamo comunque tag superficie/edifici/alberi per fare il match).
const coreQuery = `[out:json][timeout:120];
(way["highway"~"^(${DRIVABLE})$"]["area"!="yes"](${S},${W},${N},${E});
 way["building"](${S},${W},${N},${E});
 node["natural"="tree"](${S},${W},${N},${E});
 way["natural"="tree_row"](${S},${W},${N},${E}););
out geom tags;`;

// Query 2: POI reali (negozi, bar, farmacie, banche), semafori, fermate bus, moli/porto, muretti e aree verdi urbane.
const extraQuery = `[out:json][timeout:120];
(node["shop"](${S},${W},${N},${E});
 way["shop"](${S},${W},${N},${E});
 node["amenity"~"^(${AMENITY_POI})$"](${S},${W},${N},${E});
 way["amenity"~"^(${AMENITY_POI})$"](${S},${W},${N},${E});
 node["highway"="traffic_signals"](${S},${W},${N},${E});
 node["highway"="bus_stop"](${S},${W},${N},${E});
 node["public_transport"="platform"]["bus"="yes"](${S},${W},${N},${E});
 way["man_made"~"^(pier|breakwater|groyne|quay)$"](${S},${W},${N},${E});
 way["harbour"](${S},${W},${N},${E});
 way["barrier"~"^(wall|retaining_wall|city_wall)$"](${S},${W},${N},${E});
 way["leisure"~"^(park|garden)$"](${S},${W},${N},${E});
 way["landuse"~"^(grass|meadow|forest|orchard|vineyard|village_green|recreation_ground)$"](${S},${W},${N},${E});
 way["natural"="wood"](${S},${W},${N},${E}););
out geom tags;`;

const greensQuery = `[out:json][timeout:90];
(way["leisure"~"^(park|garden)$"](${S},${W},${N},${E});
 way["landuse"~"^(grass|meadow|forest|orchard|vineyard|village_green|recreation_ground)$"](${S},${W},${N},${E});
 way["natural"="wood"](${S},${W},${N},${E}););
out geom tags;`;

if (PLACES_ONLY) {
  console.log('Scarico luoghi procedurali OSM (benzinai, campetti, Villa Margherita e Villa Pepoli)...');
  const placesQuery = `[out:json][timeout:90];
(node["amenity"="fuel"](${S},${W},${N},${E});
 way["amenity"="fuel"](${S},${W},${N},${E});
 way["leisure"~"^(pitch|sports_centre|track)$"](${S},${W},${N},${E});
 way["leisure"~"^(park|garden)$"]["name"~"Margherita|Pepoli",i](${S},${W},${N},${E});
 way["highway"~"^(footway|path|pedestrian)$"](38.0155,12.5140,38.0210,12.5440););
out geom tags;`;
  const els = await overpass(placesQuery);
  const existing = JSON.parse(readFileSync(DATA_URL, 'utf8'));

  // Helper: distanza e tangente dalla strada più vicina
  const nearestRoadSeg = (x, z) => {
    let best = null, bd = Infinity;
    for (const r of existing.roads) {
      if (r.w < 4) continue;
      for (let i = 1; i < r.pts.length; i++) {
        const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const qx = ax + dx * t, qz = az + dz * t;
        const d = Math.hypot(x - qx, z - qz);
        if (d < bd) { bd = d; best = { d, qx, qz, dx, dz, len: Math.sqrt(l2), hw: r.w / 2 }; }
      }
    }
    return best;
  };
  const findCanopyBuilding = (x, z) => existing.buildings.find((b) => b.h <= 6.8 && inPoly([x, z], b.pts));
  const insideTallBuilding = (x, z) => existing.buildings.some((b) => b.h > 6.8 && inPoly([x, z], b.pts));
  const obbOf = (pts) => {
    let bestA = 0, bestLen = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l > bestLen) { bestLen = l; bestA = Math.atan2(dx, dz); }
    }
    const ca = Math.cos(bestA), sa = Math.sin(bestA);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [px, pz] of pts) {
      const u = px * sa + pz * ca, v = px * ca - pz * sa;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const cx = ((u0 + u1) / 2) * sa + ((v0 + v1) / 2) * ca;
    const cz = ((u0 + u1) / 2) * ca - ((v0 + v1) / 2) * sa;
    return { x: +cx.toFixed(1), z: +cz.toFixed(1), yaw: +bestA.toFixed(3), L: Math.min(18, Math.max(7.5, +(u1 - u0).toFixed(1))), W: Math.min(11, Math.max(4.5, +(v1 - v0).toFixed(1))) };
  };

  // 1. Benzinai (amenity=fuel): se il punto cade in un building=roof basso (<= 6.8 m), usa la sua impronta e orientamento reali!
  const rawFuels = [];
  for (const el of els) {
    const t = el.tags ?? {};
    if (t.amenity !== 'fuel') continue;
    let p;
    if (el.type === 'node') p = toXZ(el);
    else if (el.geometry?.length) p = centroid(el.geometry.map(toXZ));
    if (p) rawFuels.push([+p[0].toFixed(1), +p[1].toFixed(1)]);
  }
  const dedupFuels = dedupPoints(rawFuels, 18);
  const fuels = [];
  for (let i = 0; i < dedupFuels.length; i++) {
    let [x, z] = dedupFuels[i];
    const canopy = findCanopyBuilding(x, z);
    if (canopy) {
      const o = obbOf(canopy.pts);
      fuels.push([o.x, o.z, o.yaw, i % 4, o.L, o.W]);
      continue;
    }
    const seg = nearestRoadSeg(x, z);
    let yaw = 0;
    if (seg) {
      yaw = Math.atan2(seg.dx, seg.dz);
      const clear = seg.hw + 5.4;
      if (seg.d < clear) {
        const nx = -seg.dz / seg.len, nz = seg.dx / seg.len;
        const s0 = (x - seg.qx) * nx + (z - seg.qz) * nz >= 0 ? 1 : -1;
        const c1 = [seg.qx + nx * s0 * clear, seg.qz + nz * s0 * clear];
        const c2 = [seg.qx - nx * s0 * clear, seg.qz - nz * s0 * clear];
        const pick = !insideTallBuilding(c1[0], c1[1]) ? c1 : !insideTallBuilding(c2[0], c2[1]) ? c2 : c1;
        x = +pick[0].toFixed(1); z = +pick[1].toFixed(1);
      }
    }
    if (insideTallBuilding(x, z)) continue;
    fuels.push([x, z, +yaw.toFixed(3), i % 4, 11, 6.2]);
  }

  // 2. Campetti sportivi (leisure=pitch/track/sports_centre)
  const pitchKind = (t) => {
    const sp = (t.sport || '').toLowerCase();
    const nm = (t.name || '').toLowerCase();
    if (t.leisure === 'track' || /athletics|running/.test(sp) || /campo coni/.test(nm)) return 'a';
    if (/soccer|football|futsal|5a_side|calcio/.test(sp)) return 's';
    if (/tennis/.test(sp)) return 't';
    if (/padel/.test(sp)) return 'p';
    if (/basketball/.test(sp)) return 'b';
    if (/swimming|skateboard|roller/.test(sp) || t.building) return null;
    return 'm';
  };
  const candPitches = [];
  for (const el of els) {
    const t = el.tags ?? {};
    if (el.type !== 'way' || !/^(pitch|sports_centre|track)$/.test(t.leisure || '')) continue;
    if (!el.geometry || el.geometry.length < 4) continue;
    const pts = el.geometry.map(toXZ);
    const closed = Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.3;
    if (!closed) continue;
    const poly = simplifyPts(pts.slice(0, -1), 1.5, true);
    const area = polyArea(poly);
    const kind = pitchKind(t);
    if (!kind || poly.length < 3 || area < 90 || area > 22000) continue;
    // escludi lo Stadio Provinciale (ticket 67)
    if (/provinciale/i.test(t.name || '')) continue;
    const c = centroid(poly);
    // Campo CONI sul Lungomare: pista d'atletica rossa + campo centrale
    const finalKind = Math.hypot(c[0] + 161, c[1] + 490) < 55 ? 'a' : kind;
    candPitches.push({ s: finalKind, pts: poly, area, isCentre: t.leisure === 'sports_centre', c });
  }
  // Rimuovi i sports_centre contenitori che hanno già pitch specifici al loro interno
  const specific = candPitches.filter((p) => !p.isCentre);
  const pitches = candPitches
    .filter((p) => !p.isCentre || !specific.some((q) => inPoly(q.c, p.pts)))
    .map(({ s, pts }) => ({ s, pts }));

  // 3. Villa Regina Margherita e Villa Pepoli + sentieri interni OSM
  const villas = [];
  for (const el of els) {
    const t = el.tags ?? {};
    if (el.type !== 'way' || !/^(park|garden)$/.test(t.leisure || '') || !/Margherita|Pepoli/i.test(t.name || '')) continue;
    if (!el.geometry || el.geometry.length < 4) continue;
    const pts = el.geometry.map(toXZ);
    const closed = Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.3;
    if (!closed) continue;
    const poly = simplifyPts(pts.slice(0, -1), 2.0, true);
    const n = /Margherita/i.test(t.name) ? 'm' : 'p';
    if (!villas.some((v) => v.n === n)) villas.push({ n, pts: poly, paths: [] });
  }
  for (const el of els) {
    const t = el.tags ?? {};
    if (el.type !== 'way' || !/^(footway|path|pedestrian)$/.test(t.highway || '') || !el.geometry || el.geometry.length < 2) continue;
    const pts = simplifyPts(el.geometry.map(toXZ), 2.0, false);
    for (const v of villas) {
      const insidePts = pts.filter((p) => inPoly(p, v.pts));
      if (insidePts.length >= 2) v.paths.push(insidePts);
    }
  }

  existing.fuels = fuels;
  existing.pitches = pitches;
  existing.villas = villas;
  writeFileSync(DATA_URL, JSON.stringify(existing));
  const pCounts = {};
  for (const p of pitches) pCounts[p.s] = (pCounts[p.s] ?? 0) + 1;
  console.log(`Luoghi salvati: fuels=${fuels.length}, pitches=${pitches.length}`, pCounts, 'villas=', villas.map((v) => `${v.n}:${v.paths.length} sentieri`));
  process.exit(0);
}

if (GREENS_ONLY) {
  console.log('Scarico solo aree verdi urbane (parchi, giardini, prato, boschi, uliveti)...');
  const els = await overpass(greensQuery);
  const gOut = [];
  for (const el of els) {
    const t = el.tags ?? {};
    if (!el.geometry || el.geometry.length < 4) continue;
    const pts = el.geometry.map(toXZ);
    const closed = Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.2;
    const gk = greenKind(t);
    if (gk && closed) {
      const poly = simplifyPts(pts.slice(0, -1), 3.0, true);
      if (poly.length >= 3 && polyArea(poly) >= 40) gOut.push({ k: gk, pts: poly });
    }
  }
  const existing = JSON.parse(readFileSync(DATA_URL, 'utf8'));
  existing.greens = gOut;
  writeFileSync(DATA_URL, JSON.stringify(existing));
  const counts = {};
  for (const g of gOut) counts[g.k] = (counts[g.k] ?? 0) + 1;
  console.log(`Aree verdi salvate: ${gOut.length}`, counts);
  process.exit(0);
}

console.log(ENRICH ? 'Modalità --enrich: scarico tag reali OSM preservando geometria strade/edifici e salita.bin...' : 'Scarico completo OSM da Overpass...');
const coreElements = await overpass(coreQuery);
console.log(`Core OSM: ${coreElements.length} elementi`);
const extraElements = await overpass(extraQuery);
console.log(`Extra OSM (POI, semafori, bus, porto, muretti, verde): ${extraElements.length} elementi`);

// --- Estrazione feature extra (comune a full e --enrich) ---
const rawPois = [];
const rawSignals = [];
const rawStops = [];
const piers = [];
const walls = [];
const greens = [];
const osmTrees = []; // { pt: [x, z], k: char }

for (const el of coreElements) {
  const t = el.tags ?? {};
  if (el.type === 'node' && t.natural === 'tree') {
    osmTrees.push({ pt: toXZ(el), k: treeKind(t) });
  } else if (el.type === 'way' && t.natural === 'tree_row' && el.geometry) {
    const k = treeKind(t);
    const pts = el.geometry.map(toXZ);
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 8));
      for (let m = i === 1 ? 0 : 1; m <= n; m++) {
        osmTrees.push({ pt: [+(ax + ((bx - ax) * m) / n).toFixed(1), +(az + ((bz - az) * m) / n).toFixed(1)], k });
      }
    }
  }
}

for (const el of extraElements) {
  const t = el.tags ?? {};
  if (el.type === 'node') {
    const p = toXZ(el);
    if (t.highway === 'traffic_signals') { rawSignals.push(p); continue; }
    if (t.highway === 'bus_stop' || t.public_transport === 'platform') { rawStops.push(p); continue; }
    const cat = poiCategory(t);
    if (cat) rawPois.push([p[0], p[1], cat]);
    continue;
  }
  if (!el.geometry || el.geometry.length < 2) continue;
  const pts = el.geometry.map(toXZ);
  const closed = pts.length >= 4 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.2;

  const cat = poiCategory(t);
  if (cat && !t.leisure && !t.landuse) {
    const c = centroid(closed ? pts.slice(0, -1) : pts);
    rawPois.push([+c[0].toFixed(1), +c[1].toFixed(1), cat]);
  }
  if (t.man_made && /^(pier|breakwater|groyne|quay)$/.test(t.man_made) || t.harbour) {
    const sp = simplifyPts(closed ? pts.slice(0, -1) : pts, 2.5, closed);
    if (sp.length >= 2) piers.push(sp);
  } else if (t.barrier && /^(wall|retaining_wall|city_wall)$/.test(t.barrier)) {
    const sp = simplifyPts(pts, 3.0, false);
    if (sp.length >= 2) {
      let len = 0;
      for (let i = 1; i < sp.length; i++) len += Math.hypot(sp[i][0] - sp[i - 1][0], sp[i][1] - sp[i - 1][1]);
      if (len >= 6) walls.push(sp);
    }
  } else {
    const gk = greenKind(t);
    if (gk && closed && pts.length >= 4) {
      const poly = simplifyPts(pts.slice(0, -1), 3.0, true);
      if (poly.length >= 3 && polyArea(poly) >= 40) greens.push({ k: gk, pts: poly });
    }
  }
}

const signals = dedupPoints(rawSignals, 10);
const stops = dedupPoints(rawStops, 12);
// Deduplica POI vicini della stessa categoria (es. node + building taggati entrambi)
const pois = [];
for (const p of rawPois) {
  if (!pois.some((q) => q[2] === p[2] && Math.hypot(q[0] - p[0], q[1] - p[1]) < 4)) pois.push(p);
}

// Funzione per mappare i POI reali sugli edifici (piano terra) e associare i tag edificio/superficie.
function attachPoisToBuildings(buildings, poiList) {
  // Griglia 30 m per gli edifici
  const G = 30, grid = new Map();
  const key = (cx, cz) => `${cx},${cz}`;
  const meta = buildings.map((b, i) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of b.pts) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let gx = Math.floor((x0 - 12) / G); gx <= Math.floor((x1 + 12) / G); gx++) {
      for (let gz = Math.floor((z0 - 12) / G); gz <= Math.floor((z1 + 12) / G); gz++) {
        const k = key(gx, gz);
        (grid.get(k) ?? grid.set(k, []).get(k)).push(i);
      }
    }
    return { x0, x1, z0, z1, cx, cz };
  });

  // Priorità categoria al piano terra (farmacia > bar/ristorante > alimentari > abbigliamento > uffici > generico)
  const prio = { f: 6, b: 5, r: 5, a: 4, w: 3, o: 2, g: 1 };
  let mapped = 0;
  for (const [px, pz, cat] of poiList) {
    const cands = grid.get(key(Math.floor(px / G), Math.floor(pz / G)));
    if (!cands) continue;
    let best = -1, bestD = 11;
    for (const i of cands) {
      const m = meta[i];
      if (px >= m.x0 && px <= m.x1 && pz >= m.z0 && pz <= m.z1 && inPoly([px, pz], buildings[i].pts)) {
        best = i; bestD = 0; break;
      }
      const dx = Math.max(m.x0 - px, 0, px - m.x1), dz = Math.max(m.z0 - pz, 0, pz - m.z1);
      const d = Math.hypot(dx, dz);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best >= 0) {
      const cur = buildings[best].s;
      if (!cur || (prio[cat] ?? 0) > (prio[cur] ?? 0)) {
        if (!cur) mapped++;
        buildings[best].s = cat;
      }
    }
  }
  return mapped;
}

if (ENRICH) {
  const existing = JSON.parse(readFileSync(DATA_URL, 'utf8'));

  // 1) Arricchisci strade esistenti con `surf` ('p' basolato / 'c' acciottolato) senza toccare geometria o ordine!
  const surfWays = [];
  for (const el of coreElements) {
    if (el.type !== 'way' || !el.geometry || !el.tags?.highway) continue;
    const sc = surfaceCode(el.tags.surface);
    if (!sc) continue;
    surfWays.push({ sc, name: el.tags.name ?? '', pts: el.geometry.map(toXZ) });
  }
  const SG = 40, sGrid = new Map();
  for (const sw of surfWays) {
    for (const [x, z] of sw.pts) {
      const k = `${Math.floor(x / SG)},${Math.floor(z / SG)}`;
      (sGrid.get(k) ?? sGrid.set(k, []).get(k)).push(sw);
    }
  }
  let roadSurfHits = 0;
  for (const r of existing.roads) {
    delete r.surf;
    const seen = new Set();
    let bestSc = undefined;
    for (const [x, z] of r.pts) {
      const list = sGrid.get(`${Math.floor(x / SG)},${Math.floor(z / SG)}`);
      if (!list) continue;
      for (const sw of list) {
        if (seen.has(sw)) continue;
        seen.add(sw);
        if (sw.name && r.name && sw.name !== r.name) continue;
        // Almeno un vertice dell'OSM way a ≤ 2.5 m da un vertice della strada
        const hit = sw.pts.some(([ax, az]) => r.pts.some(([bx, bz]) => Math.hypot(ax - bx, az - bz) < 2.5));
        if (hit) { bestSc = sw.sc; break; }
      }
      if (bestSc) break;
    }
    if (bestSc) { r.surf = bestSc; roadSurfHits++; }
  }

  // 2) Arricchisci edifici esistenti con `k` (tipo), `c` (colore), `rf` (tetto), `s` (negozio/POI)
  const bGrid = new Map(), BG = 30;
  existing.buildings.forEach((b, i) => {
    delete b.k; delete b.c; delete b.rf; delete b.s;
    const [cx, cz] = centroid(b.pts);
    const k = `${Math.floor(cx / BG)},${Math.floor(cz / BG)}`;
    (bGrid.get(k) ?? bGrid.set(k, []).get(k)).push([i, cx, cz]);
  });
  let bldTagged = 0;
  for (const el of coreElements) {
    if (el.type !== 'way' || !el.geometry || !el.tags?.building) continue;
    const t = el.tags;
    const kCode = buildingKind(t), cCode = buildingColour(t), rfCode = roofCode(t), sCode = poiCategory(t);
    if (!kCode && !cCode && !rfCode && !sCode) continue;
    const pts = el.geometry.map(toXZ).slice(0, -1);
    if (pts.length < 3) continue;
    const [cx, cz] = centroid(pts);
    let best = -1, bestD = 5.0;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const list = bGrid.get(`${Math.floor(cx / BG) + dx},${Math.floor(cz / BG) + dz}`);
      if (!list) continue;
      for (const [i, bx, bz] of list) {
        const d = Math.hypot(bx - cx, bz - cz);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    if (best >= 0) {
      const b = existing.buildings[best];
      if (kCode) b.k = kCode;
      if (cCode) b.c = cCode;
      if (rfCode) b.rf = rfCode;
      if (sCode) b.s = sCode;
      bldTagged++;
    }
  }
  const poiMapped = attachPoisToBuildings(existing.buildings, pois);

  // 3) Associa specie OSM agli alberi esistenti (1 char per albero, stringa compatta `treeKinds`)
  let treeKinds = '';
  let knownTrees = 0;
  for (const [tx, tz] of existing.trees ?? []) {
    let bestK = '_', bestD = 3.5;
    for (const ot of osmTrees) {
      const d = Math.hypot(ot.pt[0] - tx, ot.pt[1] - tz);
      if (d < bestD) { bestD = d; bestK = ot.k; }
    }
    if (bestK !== '_') knownTrees++;
    treeKinds += bestK;
  }

  existing.pois = pois;
  existing.signals = signals;
  existing.stops = stops;
  existing.piers = piers;
  existing.walls = walls;
  existing.greens = greens;
  if (treeKinds) existing.treeKinds = treeKinds;

  writeFileSync(DATA_URL, JSON.stringify(existing));
  console.log(`Arricchimento completato:`);
  console.log(`  strade con surface pietra/basolato: ${roadSurfHits}/${existing.roads.length}`);
  console.log(`  edifici taggati (tipo/colore/tetto): ${bldTagged}/${existing.buildings.length}, con POI al piano terra: ${poiMapped}`);
  console.log(`  POI: ${pois.length}, semafori: ${signals.length}, fermate bus: ${stops.length}`);
  console.log(`  moli/banchine: ${piers.length}, muretti: ${walls.length}, aree verdi: ${greens.length}`);
  console.log(`  alberi con specie/tipo noto: ${knownTrees}/${(existing.trees ?? []).length}`);
  process.exit(0);
}

// --- Modalità completa (`npm run osm`): ricostruzione integrale da zero ---
// Larghezze (ticket 51): carreggiata = `width`, oppure `lanes` × 3,25 m (senza tag: 1 corsia a senso unico, 2 a doppio
// senso) più la sosta (2 m per lato: 2 lati su primary/secondary/tertiary, 1 su residential/unclassified). Dove OSM ha
// le facciate su entrambi i lati (centro storico) la strada sta nel corridoio vero (più sotto). Provinciali e regionali
// che salgono a Erice restano alla larghezza di prima (la guida in salita è tarata lì, roadWidth in src/roadnet.ts).
const WIDTH = { primary: 12, secondary: 11, tertiary: 9, unclassified: 7, residential: 7, living_street: 5, service: 4, pedestrian: 6 };
const LANE = 3.25, PARK = 2, SIDE = 2, MIN_W = 3; // MIN_W: guidabile dalle auto del gioco (1,9 m di larghezza)
const PARK_SIDES = { primary: 2, secondary: 2, tertiary: 2, unclassified: 1, residential: 1 };
const bareRoad = (name) => /Strada (Provinciale|Regionale)/.test(name ?? '');
const roads = [], buildings = [], trees = [], treeKindArr = [], rows = [];

for (const el of coreElements) {
  const t = el.tags ?? {};
  if (el.type === 'node') { trees.push(toXZ(el)); treeKindArr.push(treeKind(t)); continue; }
  if (!el.geometry) continue;
  const pts = el.geometry.map(toXZ);
  if (t.natural === 'tree_row') rows.push({ pts, k: treeKind(t) });
  // sopra il suolo senza essere un ponte: parcheggi sui tetti (multipiano di Piazza Martiri d'Ungheria, way 327481532,
  // 327481534, 1464316358, ticket 71). Nel gioco finivano a terra, dentro l'edificio.
  else if (t.highway && +t.layer > 0 && !t.bridge) continue;
  else if (t.highway) {
    const one = t.oneway === 'yes' || t.oneway === '1' ? 1 : t.oneway === '-1' ? -1 : 0;
    const surf = surfaceCode(t.surface), bare = bareRoad(t.name);
    const lanes = +t.lanes || (one ? 1 : 2), viale = /^(primary|secondary|tertiary)$/.test(t.highway);
    // `width` a volte comprende i marciapiedi (Via Virgilio: 20 m con 2 corsie): al più corsie e sosta
    const lw = +t.width ? Math.min(+t.width, lanes * LANE + 2 * PARK) : /^(service|living_street|pedestrian)$/.test(t.highway) && !+t.lanes ? (t.highway === 'service' ? 3.5 : 5) : lanes * LANE;
    roads.push({
      name: t.name ?? '',
      w: bare ? Math.max(7, +t.width || WIDTH[t.highway] || 7) : lw,
      pts: one === -1 ? pts.reverse() : pts,
      ...(one ? { oneway: 1 } : {}),
      ...(surf ? { surf } : {}),
      ...(viale ? { v: 1 } : {}), // viale: traffico e percorsi di gara (src/traffic.ts, src/route.ts)
      park: bare || +t.width ? 0 : PARK_SIDES[t.highway] ?? 0, // lati di sosta ancora da aggiungere (tolto dopo)
      bare,
    });
  } else if (t.building) {
    const h = +t.height || (+t['building:levels'] ? +t['building:levels'] * 3.2 + 0.6 : guessHeight(t.building, pts, el.id));
    const kCode = buildingKind(t), cCode = buildingColour(t), rfCode = roofCode(t), sCode = poiCategory(t);
    buildings.push({
      h: +h.toFixed(1),
      pts: pts.slice(0, -1),
      ...(kCode ? { k: kCode } : {}),
      ...(cCode ? { c: cCode } : {}),
      ...(rfCode ? { rf: rfCode } : {}),
      ...(sCode ? { s: sCode } : {}),
    });
  }
}

for (const row of rows) for (let i = 1; i < row.pts.length; i++) {
  const [ax, az] = row.pts[i - 1], [bx, bz] = row.pts[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 8));
  for (let k = i === 1 ? 0 : 1; k <= n; k++) {
    const p = [+(ax + ((bx - ax) * k) / n).toFixed(1), +(az + ((bz - az) * k) / n).toFixed(1)];
    if (!trees.some(([x, z]) => Math.hypot(x - p[0], z - p[1]) < 3)) { trees.push(p); treeKindArr.push(row.k); }
  }
}

// Unione strade spezzate (stesso nome, larghezza, sosta, senso unico e pavimentazione)
{
  const k = (p) => p[0] + ',' + p[1];
  let merged = 0;
  for (let again = true; again; ) {
    again = false;
    const uses = new Map();
    for (const r of roads) for (const p of r.pts) uses.set(k(p), (uses.get(k(p)) ?? 0) + 1);
    for (let a = 0; a < roads.length && !again; a++) for (let b = 0; b < roads.length && !again; b++) {
      const A = roads[a], B = roads[b];
      if (a === b || A.name !== B.name || A.w !== B.w || A.park !== B.park || !A.v !== !B.v || !A.oneway !== !B.oneway || A.surf !== B.surf) continue;
      const end = k(A.pts.at(-1));
      if (uses.get(end) !== 2) continue;
      let pts = null;
      if (k(B.pts[0]) === end) pts = B.pts;
      else if (!A.oneway && k(B.pts.at(-1)) === end) pts = [...B.pts].reverse();
      if (!pts || k(pts.at(-1)) === k(A.pts[0])) continue;
      A.pts = A.pts.concat(pts.slice(1)); roads.splice(b, 1); merged++; again = true;
    }
  }
  console.log(`strade unite: ${merged}`);
}

// Strade nel corridoio tra le facciate OSM: ogni 4 m la distanza dalla facciata a ciascun lato (fino a 15 m), dove le
// facciate ci sono in almeno metà dei punti. Prima si toglie la sosta,
// poi il marciapiede: allora è un vicolo (`alley`, senza marciapiedi), asfaltato da facciata a facciata.
// ponytail: una larghezza per strada intera (la mediana), anche se in un tratto si allarga; larghezze a tratti se serve.
{
  const G = 20, grid = new Map();
  for (const b of buildings) for (let i = 0; i < b.pts.length; i++) {
    const a = b.pts[i], c = b.pts[(i + 1) % b.pts.length];
    for (let x = Math.floor(Math.min(a[0], c[0]) / G); x <= Math.floor(Math.max(a[0], c[0]) / G); x++)
      for (let z = Math.floor(Math.min(a[1], c[1]) / G); z <= Math.floor(Math.max(a[1], c[1]) / G); z++)
        (grid.get(x + ',' + z) ?? grid.set(x + ',' + z, []).get(x + ',' + z)).push([a, c]);
  }
  const R = 15;
  const ray = (p, d) => { // distanza dalla prima facciata lungo p + s·d, o null
    let best = R;
    for (let s = 0; s <= R + G / 2; s += G / 2) for (const [a, c] of grid.get(Math.floor((p[0] + d[0] * s) / G) + ',' + Math.floor((p[1] + d[1] * s) / G)) ?? []) {
      const ex = c[0] - a[0], ez = c[1] - a[1], den = d[0] * ez - d[1] * ex;
      if (Math.abs(den) < 1e-9) continue;
      const ax = a[0] - p[0], az = a[1] - p[1], tt = (ax * ez - az * ex) / den, u = (ax * d[1] - az * d[0]) / den;
      if (tt >= 0 && u >= 0 && u <= 1 && tt < best) best = tt;
    }
    return best < R ? best : null;
  };
  // larghezza libera attorno all'asse: due volte la distanza mediana dalla facciata più vicina tra i due lati (la strada
  // è centrata sull'asse OSM, che non sempre sta a metà tra le case)
  const corridor = (pts) => {
    const side = [[], []]; let n = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1) continue;
      const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      for (let s = Math.min(4, L / 2); s < L; s += 4, n++) [[-d[1], d[0]], [d[1], -d[0]]].forEach((nn, k) => {
        const h = ray([a[0] + d[0] * s, a[1] + d[1] * s], nn);
        if (h !== null) side[k].push(h);
      });
    }
    const med = side.filter((g) => g.length >= 3 && g.length >= n / 2).map((g) => g.sort((x, y) => x - y)[g.length >> 1]);
    return med.length ? 2 * Math.min(...med) : null;
  };
  let narrowed = 0, alleys = 0;
  for (const r of roads) {
    const C = r.bare ? null : corridor(r.pts);
    const want = r.w + r.park * PARK;
    if (C === null || C - 2 * SIDE >= want) r.w = want;
    else if (C - 2 * SIDE >= r.w) { r.w = C - 2 * SIDE; narrowed++; } // meno sosta, marciapiedi fino alle facciate
    else { r.w = Math.max(MIN_W, C); r.alley = 1; alleys++; }
    r.w = +r.w.toFixed(1);
    delete r.park; delete r.bare;
  }
  console.log(`strade nel corridoio delle facciate: ${narrowed} con meno sosta, ${alleys} vicoli senza marciapiedi`);
}

// Arretramento facciate (dove una facciata entra in carreggiata o marciapiede) e pulizia alberi in carreggiata
{
  const CELL = 25, grid = new Map();
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], c = r.w / 2 + (r.alley ? 0 : SIDE);
    for (let cx = Math.floor((Math.min(a[0], b[0]) - c) / CELL); cx <= Math.floor((Math.max(a[0], b[0]) + c) / CELL); cx++)
      for (let cz = Math.floor((Math.min(a[1], b[1]) - c) / CELL); cz <= Math.floor((Math.max(a[1], b[1]) + c) / CELL); cz++)
        (grid.get(cx + ',' + cz) ?? grid.set(cx + ',' + cz, []).get(cx + ',' + cz)).push([a, b, c, r.w / 2]);
  }
  const near = ([x, z]) => grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? [];
  const push = (p) => {
    for (const [a, b, c] of near(p)) {
      const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2));
      const qx = a[0] + dx * t, qz = a[1] + dz * t, d = Math.hypot(p[0] - qx, p[1] - qz);
      if (d < c && d > 1e-3) { p[0] = +(qx + ((p[0] - qx) / d) * c).toFixed(1); p[1] = +(qz + ((p[1] - qz) / d) * c).toFixed(1); }
    }
  };
  let moved = 0, dropped = 0;
  for (let i = buildings.length - 1; i >= 0; i--) {
    const b = buildings[i], a0 = polyArea(b.pts), before = JSON.stringify(b.pts);
    for (let k = 0; k < 2; k++) b.pts.forEach(push);
    if (JSON.stringify(b.pts) !== before) moved++;
    if (polyArea(b.pts) < Math.max(15, a0 * 0.4)) { buildings.splice(i, 1); dropped++; }
  }
  const before = trees.length;
  for (let i = trees.length - 1; i >= 0; i--) {
    const p = trees[i];
    if (near(p).some(([a, b, , hw]) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t) < hw - 0.2; })) {
      trees.splice(i, 1); treeKindArr.splice(i, 1);
    }
  }
  console.log(`facciate arretrate: ${moved} edifici, ${dropped} tolti; alberi in strada tolti: ${before - trees.length}`);
}

attachPoisToBuildings(buildings, pois);

// Costa e spiagge
const COAST = '38.000,12.48,38.075,12.66';
const coast = await overpass(`[out:json][timeout:90];way["natural"="coastline"](${COAST});out geom;`);
const beach = (await overpass(`[out:json][timeout:90];way["natural"="beach"]["surface"!~"rock|stone|pebbles"](${COAST});out geom;`))
  .filter((w) => w.nodes[0] === w.nodes.at(-1)).map((w) => w.geometry.map(toXZ).slice(0, -1));
const land = [], open = coast.filter((w) => w.nodes[0] !== w.nodes.at(-1));
for (const w of coast) if (w.nodes[0] === w.nodes.at(-1)) land.push(w.geometry.map(toXZ).slice(0, -1));
const chain = [open.find((w) => !open.some((v) => v.nodes.at(-1) === w.nodes[0]))];
while (chain.length < open.length) chain.push(open.find((w) => w.nodes[0] === chain.at(-1).nodes.at(-1)));
const shore = chain.flatMap((w, i) => (i ? w.geometry.slice(1) : w.geometry)).map(toXZ);
const [first, last] = [shore[0], shore.at(-1)];
land.push([...shore, [14000, last[1]], [14000, first[1]]]);

const out = {
  attribution: '© OpenStreetMap contributors (ODbL)',
  origin: ORIGIN,
  roads,
  buildings,
  trees,
  treeKinds: treeKindArr.join(''),
  pois,
  signals,
  stops,
  piers,
  walls,
  greens,
  land,
  beach,
};
writeFileSync(DATA_URL, JSON.stringify(out));
console.log(`strade ${roads.length}, edifici ${buildings.length}, alberi ${trees.length}, POI ${pois.length}, semafori ${signals.length}, fermate ${stops.length}, moli ${piers.length}, muretti ${walls.length}, verde ${greens.length}`);

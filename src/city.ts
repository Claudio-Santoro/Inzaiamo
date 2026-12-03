// Dati OSM (già in metri locali, vedi scripts/fetch-osm.mjs) → strade a nastro + edifici estrusi, ciascuno in UNA mesh.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { streetDetails, oneFace, ROAD_COLOR } from './streets';
import { facadeMaterial, tagBuilding } from './facades';
import { buildRoute, ANELLO_FARDELLA, ANELLO_LUNGOMARE } from './route';
import { flatTerrain, hazeMaterial, type Terrain } from './terrain';
import { bakeCar } from './carModel';
import { positionWorld, time, mx_noise_vec3, vec3, normalize, transformNormalToView } from 'three/tsl';

type Pt = [number, number];
export type CityData = {
  roads: { name: string; w: number; pts: Pt[]; oneway?: 1; alley?: 1 }[];
  buildings: { h: number; pts: Pt[] }[];
  trees?: Pt[];
  land?: Pt[][]; // terraferma e isolotti dalla costa OSM (scripts/fetch-osm.mjs)
  beach?: Pt[][]; // spiagge di sabbia, sulla terraferma a filo della costa
};

export const SEA_Y = -0.8; // pelo dell'acqua: sotto la banchina (0) e sopra il fondo della sabbia in discesa

// Centro storico: tufo e intonaci ocra; città nuova: intonaci chiari, bianchi e pastello delle palazzine.
const FACADES_OLD = ['#d9bf8c', '#cfae78', '#e0c99c', '#c9a46e', '#d8c4a0', '#bfa27a'];
// Erice: pietra calcarea grigio-beige del borgo medievale.
const FACADES_ERICE = ['#a8997d', '#9c8e74', '#b3a487', '#928670', '#ad9f84', '#a19378'];
const ERICE_X = 4200;
const FACADES_NEW = ['#eadfc8', '#e3d0ae', '#f0e6d2', '#e6cfa6', '#e8c9b4', '#ddd3bf', '#efdcb4', '#d8c7aa', '#f2ece0'];

export function buildCity(data: CityData, scene: THREE.Scene, world: any, terrain: Terrain = flatTerrain()) {
  // Terreno: Trapani è piatta. La terraferma viene dalla costa OSM, con una banchina di pietra lungo la riva; sotto c'è
  // il mare, senza fondo: chi esce dalla banchina cade in acqua (car.ts lo fa galleggiare e poi lo riporta in strada).
  const polys = data.land ?? [[[-3000, -3000], [3000, -3000], [3000, 3000], [-3000, 3000]]];
  const landGeo = mergeGeometries(polys.map((pts) =>
    new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2)))!;
  const land = new THREE.Mesh(landGeo, new THREE.MeshStandardMaterial({ color: '#a69c7d', roughness: 1 }));
  land.receiveShadow = true;
  scene.add(land);
  // Riva: banchina verticale di pietra, tranne davanti alle spiagge dove la sabbia scende in acqua per 10 m.
  const beaches = data.beach ?? [];
  const quay: number[] = [], shoal: number[] = [];
  for (const pts of polys) for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, bz - az) || 1;
    const mid: Pt = [(ax + bx) / 2, (az + bz) / 2];
    let nx = -(bz - az) / l, nz = (bx - ax) / l; // normale verso terra
    if (!inPoly([mid[0] + nx * 1.5, mid[1] + nz * 1.5], pts)) { nx = -nx; nz = -nz; }
    // la sabbia OSM non arriva sempre fino alla linea di costa: si cerca fino a 12 m nell'entroterra
    if (beaches.some((b) => [1.5, 6, 12].some((k) => inPoly([mid[0] + nx * k, mid[1] + nz * k], b)))) {
      const [cx, cz, dx, dz] = [bx - nx * 10, bz - nz * 10, ax - nx * 10, az - nz * 10];
      shoal.push(ax, 0.02, az, bx, 0.02, bz, cx, -1.6, cz, ax, 0.02, az, cx, -1.6, cz, dx, -1.6, dz);
    } else quay.push(ax, 0, az, bx, 0, bz, bx, -2, bz, ax, 0, az, bx, -2, bz, ax, -2, az);
  }
  const tris = (v: number[]) => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; };
  scene.add(new THREE.Mesh(tris(quay), new THREE.MeshStandardMaterial({ color: '#a39b88', roughness: 0.95, side: THREE.DoubleSide })));
  const sand = new THREE.MeshStandardMaterial({ color: '#e2cd9c', roughness: 1, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(tris(shoal), sand));
  // Collisioni del suolo: terraferma + sabbia in discesa, nei due versi (Jolt ignora le facce posteriori).
  const ground = [...landGeo.toNonIndexed().getAttribute('position').array, ...shoal];
  for (let i = 0, n = ground.length; i < n; i += 9) ground.push(...ground.slice(i + 6, i + 9), ...ground.slice(i + 3, i + 6), ...ground.slice(i, i + 3));
  world.createStaticMeshQueued({ key: 'suolo', positions: Float32Array.from(ground), indices: Uint32Array.from({ length: ground.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });
  if (beaches.length) {
    const b = new THREE.Mesh(mergeGeometries(beaches.map((pts) =>
      new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2)))!, sand);
    b.position.y = 0.02;
    b.receiveShadow = true;
    scene.add(b);
  }
  scene.add(sea());
  // Abitato: celle di 20 m con un vertice di edificio entro una cella. Fuori, niente marciapiedi né arredo, e in salita
  // le strade hanno la sezione completa (banchine e scarpate).
  const built = new Set<number>(), bk = (x: number, z: number) => (Math.floor(x / 20) + 4096) * 8192 + Math.floor(z / 20) + 4096;
  for (const b of data.buildings) for (const [x, z] of b.pts) built.add(bk(x, z));
  const builtUp = ([x, z]: Pt) => { for (let dz = -20; dz <= 20; dz += 20) for (let dx = -20; dx <= 20; dx += 20) if (built.has(bk(x + dx, z + dz))) return true; return false; };
  // Monte di Erice (terrain.ts, hillroads.ts): prima le strade (levigate; il terreno si adatta a loro), poi mesh e collisioni.
  const hillRoads = terrain.roads(data.roads, builtUp), { profiles, level } = hillRoads;
  const banded = (ri: number) => hillRoads.kind[ri] === 'band';
  terrain.build(scene);
  terrain.colliders(world);
  const hill: number[] = []; // collisioni di carreggiate e incroci sul pendio (in piano basta il suolo)

  // Strade: per ogni punto della polilinea, due vertici spostati di ±w/2 sulla normale media. Sul pendio i punti sono
  // quelli del profilo (ogni 5 m, quota liscia, piano in sezione), appena sopra il ripiano del terreno.
  const pos: number[] = [], idx: number[] = [];
  data.roads.forEach((r, ri) => {
    if (banded(ri)) return; // ha la sua sezione completa
    const pr = profiles[ri], pts = pr ?? r.pts.map(([x, z]): [number, number, number] => [x, z, 0]);
    const base = pos.length / 3, n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * r.w * 0.5, nz = (dx / len) * r.w * 0.5;
      const [x, z, y] = pts[i];
      pos.push(x + nx, y + 0.03, z + nz, x - nx, y + 0.03, z - nz);
      if (i > 0) {
        const k = base + (i - 1) * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        if (pr) {
          const P = (v: number, c: number) => pos[v * 3 + c];
          for (const t of [k, k + 1, k + 2, k + 1, k + 3, k + 2]) hill.push(P(t, 0), P(t, 1), P(t, 2));
        }
      }
    }
  });
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  const roads = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ color: ROAD_COLOR, roughness: 0.85, side: THREE.DoubleSide }));
  roads.receiveShadow = true;
  scene.add(roads);
  // Incroci, marciapiedi e segnaletica in una mesh; marciapiedi e cordoli sono anche collisioni (si sale sul cordolo).
  // Si costruiscono subito (~150 ms su desktop) perché la fisica deve essere uguale su ogni dispositivo dal primo passo.
  // Le strade che salgono a Erice (provinciali e regionali): niente marciapiedi né sosta, come chiesto.
  const details = streetDetails(data.roads, builtUp, (id) => banded(id) || /Strada (Provinciale|Regionale)/.test(data.roads[id].name), banded);
  // Strade in salita con sezione completa: carreggiata, banchine, scarpate e raccordo, divise in celle come il resto.
  if (hillRoads.band.pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(hillRoads.band.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(hillRoads.band.col, 3));
    g.computeVertexNormals();
    scene.add(split(g, hazeMaterial(), 1500, false));
    for (const v of hillRoads.band.solid) hill.push(v);
  }
  // Sul pendio i dettagli (incroci, marciapiedi, segnaletica) salgono alla quota stradale; l'asfalto degli incroci lì
  // diventa anche collisione.
  const lift = (a: ArrayLike<number> & { [i: number]: number }) => { for (let i = 0; i < a.length; i += 3) { const y = level(a[i], a[i + 2]); if (y) a[i + 1] += y; } };
  lift(details.geometry.getAttribute('position').array as Float32Array);
  lift(details.solid);
  lift(details.asphalt);
  details.geometry.computeVertexNormals();
  for (let i = 0; i < details.asphalt.length; i += 9) if (details.asphalt[i + 1] > 0.1) hill.push(...details.asphalt.subarray(i, i + 9));
  // A pezzi da 60k triangoli: una mesh unica da centinaia di migliaia Jolt non riesce a costruirla (e il kit la scarta).
  if (hill.length) {
    const p = oneFace(hill), CH = 60000 * 9;
    for (let o = 0; o < p.length; o += CH) {
      const part = p.subarray(o, Math.min(p.length, o + CH));
      world.createStaticMeshQueued({ key: 'strade in salita ' + o / CH, positions: part, indices: Uint32Array.from({ length: part.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });
    }
  }
  // Percorsi di gara sgombri: niente auto in sosta entro 8 m dalla linea (i circuiti di Burnout sono chiusi).
  const race = [buildRoute(data, ANELLO_FARDELLA).pts, buildRoute(data, ANELLO_LUNGOMARE).pts];
  details.parked = details.parked.filter(([x, z]) => terrain.H(x, z) === 0 && !race.some((pts) => pts.some((a, i) => segDist(x, z, a, pts[(i + 1) % pts.length]) < 8)));
  scene.add(split(details.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 600, false));
  world.createStaticMeshQueued({ key: 'marciapiedi', positions: details.solid, indices: Uint32Array.from({ length: details.solid.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });

  // Arredo: lampioni e auto in sosta, una InstancedMesh ciascuno; contro entrambi ci si schianta.
  // ponytail: auto in sosta statiche (sono muri), dinamiche quando ci saranno i danni (ticket 05).
  const yq = (a: number) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
  const lampGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.07, 0.1, 7, 5).translate(0, 3.5, 0).toNonIndexed(),
    new THREE.BoxGeometry(1.6, 0.08, 0.08).translate(0.75, 6.9, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.5, 0.12, 0.25).translate(1.4, 6.85, 0).toNonIndexed(),
  ])!;
  const lamps = details.lamps.map(([x, z, a]) => [x, z, a, level(x, z) + 0.15]), parked = details.parked.map(([x, z, a]) => [x, z, a, level(x, z)]);
  scene.add(instances(lampGeo, new THREE.MeshStandardMaterial({ color: '#3d4245', roughness: 0.6, metalness: 0.5 }), lamps));
  const carGeo = bakeCar().translate(0, 0.6, 0); // la stessa auto del traffico, ruote a terra
  const PARKED = ['#d9d6cf', '#8c9196', '#2c3036', '#6d2a2a', '#2f4a63', '#b9b4a6', '#54606b', '#f0eee8'];
  const cars = instances(carGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 }), parked, (i) => PARKED[(i * 37) % PARKED.length]);
  cars.traverse((o) => (o.castShadow = true));
  scene.add(cars);
  world.createStaticCompound([
    ...lamps.map(([x, z, , y]) => ({ x, y: y + 3.5, z, hx: 0.12, hy: 3.5, hz: 0.12 })),
    ...parked.map(([x, z, a, y]) => ({ x, y: y + 0.75, z, hx: 0.88, hy: 0.7, hz: 2.05, rotation: yq(a) })),
  ]);

  // Edifici: ExtrudeGeometry triangola anche il tetto; il colore per-edificio sta nei vertici.
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  const tanks: [number, number, number, number][] = [], merlons: THREE.BufferGeometry[] = [];
  data.buildings.forEach((b, i) => {
    if (b.pts.length < 3) return;
    const cx = b.pts.reduce((s, p) => s + p[0], 0) / b.pts.length, cz = b.pts.reduce((s, p) => s + p[1], 0) / b.pts.length;
    const ligny = Math.hypot(cx - LIGNY[0], cz - LIGNY[1]) < 30;
    if (ligny) { b = { ...b, h: 15 }; merlons.push(battlements(b.pts, b.h)); }
    // Sul pendio: base sotto il punto più basso del lotto, e il palazzo si allunga verso valle (piano in più a valle).
    const hs = b.pts.map(([x, z]) => terrain.H(x, z)), lo = Math.min(...hs), hi = Math.max(...hs);
    const y0 = hi > 0 ? lo - 0.5 : 0, depth = b.h + (hi > 0 ? hi - lo + 0.5 : 0);
    // Cisterne d'acqua sui tetti delle palazzine: tipiche della Sicilia (una o due, a caso fisso).
    const rr = ((i * 40503) >>> 0) % 100;
    if (cx > -1000 && cx < ERICE_X && b.h > 9 && rr < 70 && inPoly([cx, cz], b.pts)) {
      tanks.push([cx, cz, rr, y0 + depth]);
      if (rr < 30 && inPoly([cx + 2.2, cz], b.pts)) tanks.push([cx + 2.2, cz, rr * 2, y0 + depth]);
    }
    const shape = new THREE.Shape(b.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    g.rotateX(-Math.PI / 2).translate(0, y0, 0);
    const pal = b.pts[0][0] < -1000 ? FACADES_OLD : b.pts[0][0] > ERICE_X ? FACADES_ERICE : FACADES_NEW, r = ((i * 2654435761) >>> 0) / 4294967296;
    // Erice: seme ≥ 2 = borgo medievale nello shader (conci di pietra, porte al piano terra, niente balconi).
    tagBuilding(g, c.set(ligny ? '#cdb084' : pal[Math.floor(r * 7919) % pal.length]), depth, ligny ? -1 : pal === FACADES_ERICE ? 2 + r * 0.99 : r);
    parts.push(g);
  });
  const bGeo = mergeGeometries(parts)!;
  const tankGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.3, 10).translate(0, 0.95, 0).toNonIndexed();
  const legs = new THREE.BoxGeometry(1.1, 0.3, 1.1).translate(0, 0.15, 0).toNonIndexed();
  const TANKS = ['#e8e4da', '#cfd6dc', '#d9cdb3', '#9aa4ad'];
  scene.add(instances(mergeGeometries([tankGeo, legs])!, new THREE.MeshStandardMaterial({ roughness: 0.5 }), tanks, (i) => TANKS[tanks[i][2] % TANKS.length]));
  scene.add(landmarks(merlons));
  parts.forEach((g) => g.dispose());
  scene.add(split(bGeo, facadeMaterial(), Infinity, true)); // la sagoma della città resta visibile fino alla foschia

  // Collisioni edifici: una sola mesh statica con la stessa geometria che si vede.
  const v = bGeo.getAttribute('position').array as Float32Array;
  world.createStaticMeshQueued({ key: 'edifici', positions: v, indices: Uint32Array.from({ length: v.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });
  world.pumpMeshQueue(Infinity); // tutte subito (suolo, marciapiedi, edifici): con un tetto, l'ultima restava in coda

  // Alberi (filari di Via Fardella e alberi singoli OSM): una InstancedMesh, cioè una draw call, e un solo
  // corpo statico composto per i tronchi, contro cui ci si schianta.
  // Palme dove gli alberi stanno vicino al mare (lungomare, Villa Margherita, piazze sulla costa); altrove alberi.
  const coast = (data.land ?? []).flat();
  const nearSea = ([x, z]: Pt) => coast.some(([a, b]) => Math.abs(a - x) < 90 && Math.abs(b - z) < 90 && Math.hypot(a - x, b - z) < 90);
  const palms = (data.trees ?? []).filter(nearSea);
  scene.add(palmTrees(palms));
  const trees = (data.trees ?? []).filter((p) => !nearSea(p));
  world.createStaticCompound(palms.map(([x, z]) => ({ x, y: 1.5, z, hx: 0.25, hy: 1.5, hz: 0.25 })));
  if (trees.length) {
    const trunk = new THREE.CylinderGeometry(0.16, 0.22, 2.4, 6).translate(0, 1.2, 0);
    const crown = new THREE.IcosahedronGeometry(1.8, 0).scale(1, 0.85, 1).translate(0, 3.5, 0);
    paint(trunk, '#6e5238'); paint(crown, '#ffffff'); // la chioma prende il verde dall'instanceColor
    const geo = mergeGeometries([trunk.toNonIndexed(), crown])!;
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), trees.length);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const GREENS = ['#5b7f3a', '#4d7434', '#6a8a42', '#557a3c'];
    trees.forEach(([x, z], i) => {
      const r = ((i * 2654435761) >>> 0) / 4294967296; // pseudo-casuale fisso: stessi alberi su ogni dispositivo
      sc.setScalar(0.85 + r * 0.4);
      mtx.compose(new THREE.Vector3(x, level(x, z), z), q.setFromAxisAngle(up, r * 6.28), sc);
      mesh.setMatrixAt(i, mtx);
      mesh.setColorAt(i, c.set(GREENS[i % GREENS.length]));
    });
    mesh.castShadow = true;
    scene.add(mesh);
    trunk.dispose(); crown.dispose();
    world.createStaticCompound(trees.map(([x, z]) => ({ x, y: level(x, z) + 1.5, z, hx: 0.25, hy: 1.5, hz: 0.25 })));
  }

  // Partenza: a metà del tratto più lungo di Via Fardella, rivolti lungo la strada.
  const fardella = data.roads.filter((r) => r.name.includes('Fardella') && r.pts.length > 1)
    .sort((a, b) => b.pts.length - a.pts.length)[0] ?? data.roads[0];
  const m = Math.floor((fardella.pts.length - 1) / 2);
  const [x0, z0] = fardella.pts[m], [x1, z1] = fardella.pts[m + 1];
  return { x: x0, z: z0, heading: Math.atan2(-(z1 - z0), x1 - x0), level, roadKind: hillRoads.kind };
}

function paint(g: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color), n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(() => [c.r, c.g, c.b]), 3));
}

// Mare: un piano grande appena sotto la banchina, liscio e scuro, con onde leggere nella normale (rumore che scorre):
// il colore lo fanno soprattutto i riflessi del cielo (mappa d'ambiente di sky.ts).
function sea() {
  const m = new THREE.MeshStandardNodeMaterial({ color: '#174a5e', roughness: 0.08, metalness: 0 });
  const p = positionWorld.xz.mul(0.06);
  const n = mx_noise_vec3(vec3(p.x, p.y, time.mul(0.25)));
  m.normalNode = transformNormalToView(normalize(vec3(n.x.mul(0.12), 1, n.y.mul(0.12))));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2), m);
  mesh.position.y = SEA_Y;
  mesh.receiveShadow = true;
  return mesh;
}

// Punto dentro poligono (pari/dispari), nel piano x-z.
function inPoly([x, z]: Pt, poly: Pt[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// Arredo a celle di CELL metri, una InstancedMesh per cella: si disegnano solo le celle vicine (near) e nel campo
// visivo (frustum culling di three, anche per le ombre). Su tutta Trapani sono migliaia di oggetti.
const CELL = 250, NEAR = 350;
const cells: { o: THREE.Object3D; c: THREE.Vector3; near: number }[] = [];

// Geometria non indicizzata → una mesh per cella (triangoli assegnati per baricentro). Il frustum culling di three
// scarta le celle fuori vista (anche dalla mappa d'ombra); cullCity spegne quelle oltre `near` metri.
function split(geo: THREE.BufferGeometry, mat: THREE.Material, near: number, shadow: boolean) {
  const P = geo.getAttribute('position').array, names = Object.keys(geo.attributes), byCell = new Map<string, number[]>();
  for (let t = 0; t < P.length / 9; t++) {
    const x = (P[t * 9] + P[t * 9 + 3] + P[t * 9 + 6]) / 3, z = (P[t * 9 + 2] + P[t * 9 + 5] + P[t * 9 + 8]) / 3;
    const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    (byCell.get(k) ?? byCell.set(k, []).get(k)!).push(t);
  }
  const group = new THREE.Group();
  for (const tris of byCell.values()) {
    const g = new THREE.BufferGeometry();
    for (const name of names) {
      const a = geo.getAttribute(name), n = a.itemSize * 3, out = new Float32Array(tris.length * n);
      tris.forEach((t, i) => out.set((a.array as Float32Array).subarray(t * n, t * n + n), i * n));
      g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = shadow; m.receiveShadow = true;
    group.add(m); cells.push({ o: m, c: g.boundingSphere!.center, near });
  }
  geo.dispose();
  return group;
}
function instances(geo: THREE.BufferGeometry, mat: THREE.Material, at: number[][], color?: (i: number) => string) {
  const group = new THREE.Group(), byCell = new Map<string, number[]>();
  at.forEach(([x, z], i) => { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; byCell.set(k, [...(byCell.get(k) ?? []), i]); });
  const m = new THREE.Matrix4(), c = new THREE.Color();
  for (const list of byCell.values()) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((i, j) => {
      const [x, z, a, y = 0] = at[i];
      mesh.setMatrixAt(j, m.makeRotationY(a).setPosition(x, y, z));
      if (color) mesh.setColorAt(j, c.set(color(i)));
    });
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    group.add(mesh); cells.push({ o: mesh, c: mesh.boundingSphere!.center, near: NEAR });
  }
  return group;
}

/** Ogni frame: accende solo le celle entro la loro distanza dalla camera. */
export function cullCity(p: THREE.Vector3) {
  for (const k of cells) k.o.visible = k.c.distanceTo(p) < k.near + CELL * 0.71;
}

// Monumenti del porto: Torre di Ligny (edificio OSM rialzato e merlato) e il Castello della Colombaia sul suo isolotto
// (in OSM è una relazione, non un edificio: torre ottagonale sopra il bastione, forme semplici dalle foto).
const LIGNY: Pt = [-2461, -36], COLOMBAIA: Pt = [-2551, 862];

function battlements(pts: Pt[], h: number) {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, bz - az);
    for (let s = 0.6; s < l - 0.4; s += 1.8)
      out.push(new THREE.BoxGeometry(0.9, 1, 0.6).rotateY(Math.atan2(bx - ax, bz - az)).translate(ax + ((bx - ax) * s) / l, h + 0.5, az + ((bz - az) * s) / l).toNonIndexed());
  }
  return mergeGeometries(out)!;
}

function landmarks(extra: THREE.BufferGeometry[]) {
  const [x, z] = COLOMBAIA;
  const fort = new THREE.CylinderGeometry(24, 26, 8, 8).translate(x, 4, z).toNonIndexed();
  const tower = new THREE.CylinderGeometry(6.5, 7.2, 24, 8).rotateY(Math.PI / 8).translate(x + 4, 8 + 12, z - 2).toNonIndexed();
  const ring: Pt[] = Array.from({ length: 8 }, (_, i) => [x + 4 + Math.cos(i * Math.PI / 4) * 6.3, z - 2 + Math.sin(i * Math.PI / 4) * 6.3]);
  const ringFort: Pt[] = Array.from({ length: 8 }, (_, i) => [x + Math.cos(i * Math.PI / 4 + Math.PI / 8) * 23.5, z + Math.sin(i * Math.PI / 4 + Math.PI / 8) * 23.5]);
  const geo = mergeGeometries([fort, tower, battlements(ring, 32), battlements(ringFort, 8), ...extra])!;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#cdb084', roughness: 0.95, flatShading: true }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Palme: fusto alto e sottile, otto fronde che ricadono (colori nei vertici: l'instanceColor tingerebbe anche il fusto).
function palmTrees(at: Pt[]) {
  const trunk = new THREE.CylinderGeometry(0.17, 0.3, 7, 6).translate(0, 3.5, 0).toNonIndexed();
  paint(trunk, '#9c8a6c');
  const fronds = Array.from({ length: 8 }, (_, k) => {
    const f = new THREE.BoxGeometry(0.7, 0.05, 3.2).translate(0, 0, 1.6).rotateX(0.45 + (k % 2) * 0.25).rotateY((k * Math.PI) / 4).translate(0, 7, 0).toNonIndexed();
    paint(f, k % 3 ? '#5f8a3c' : '#6f9846');
    return f;
  });
  const geo = mergeGeometries([trunk, ...fronds])!;
  const r = (i: number) => ((i * 2654435761) >>> 0) / 4294967296;
  const g = instances(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), at.map(([x, z], i) => [x, z, r(i) * 6.28]));
  g.traverse((o) => (o.castShadow = true));
  return g;
}

function segDist(x: number, z: number, [ax, az]: Pt, [bx, bz]: Pt) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

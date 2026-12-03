// Dati OSM (già in metri locali, vedi scripts/fetch-osm.mjs) → strade a nastro + edifici estrusi, ciascuno in UNA mesh.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { streetDetails, ROAD_COLOR } from './streets';
import { facadeMaterial, tagBuilding } from './facades';
import { positionWorld, time, mx_noise_vec3, vec3, normalize, transformNormalToView } from 'three/tsl';

type Pt = [number, number];
export type CityData = {
  roads: { name: string; w: number; pts: Pt[] }[];
  buildings: { h: number; pts: Pt[] }[];
  trees?: Pt[];
  land?: Pt[][]; // terraferma e isolotti dalla costa OSM (scripts/fetch-osm.mjs)
  beach?: Pt[][]; // spiagge di sabbia, sulla terraferma a filo della costa
};

export const SEA_Y = -0.8; // pelo dell'acqua: sotto la banchina (0) e sopra il fondo della sabbia in discesa

const FACADES = ['#e2d2b3', '#d6c09b', '#ecdfc8', '#cdb38a', '#e8d9bd', '#c7a982']; // intonaci e tufo trapanesi

export function buildCity(data: CityData, scene: THREE.Scene, world: any) {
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

  // Strade: per ogni punto della polilinea, due vertici spostati di ±w/2 sulla normale media.
  const pos: number[] = [], idx: number[] = [];
  for (const r of data.roads) {
    const base = pos.length / 3, n = r.pts.length;
    for (let i = 0; i < n; i++) {
      const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * r.w * 0.5, nz = (dx / len) * r.w * 0.5;
      const [x, z] = r.pts[i];
      pos.push(x + nx, 0.03, z + nz, x - nx, 0.03, z - nz);
      if (i > 0) { const k = base + (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  const roads = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ color: ROAD_COLOR, roughness: 0.85, side: THREE.DoubleSide }));
  roads.receiveShadow = true;
  scene.add(roads);
  // Incroci, marciapiedi e segnaletica in una mesh; marciapiedi e cordoli sono anche collisioni (si sale sul cordolo).
  // Si costruiscono subito (~150 ms su desktop) perché la fisica deve essere uguale su ogni dispositivo dal primo passo.
  const details = streetDetails(data.roads);
  const streets = new THREE.Mesh(details.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  streets.receiveShadow = true;
  scene.add(streets);
  world.createStaticMeshQueued({ key: 'marciapiedi', positions: details.solid, indices: Uint32Array.from({ length: details.solid.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });

  // Edifici: ExtrudeGeometry triangola anche il tetto; il colore per-edificio sta nei vertici.
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  data.buildings.forEach((b, i) => {
    if (b.pts.length < 3) return;
    const shape = new THREE.Shape(b.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    tagBuilding(g, c.set(FACADES[i % FACADES.length]), b.h, ((i * 2654435761) >>> 0) / 4294967296);
    parts.push(g);
  });
  const bGeo = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  const buildings = new THREE.Mesh(bGeo, facadeMaterial());
  buildings.castShadow = buildings.receiveShadow = true;
  scene.add(buildings);

  // Collisioni edifici: una sola mesh statica con la stessa geometria che si vede.
  const v = bGeo.getAttribute('position').array as Float32Array;
  world.createStaticMeshQueued({ key: 'edifici', positions: v, indices: Uint32Array.from({ length: v.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });
  world.pumpMeshQueue(2);

  // Alberi (filari di Via Fardella e alberi singoli OSM): una InstancedMesh, cioè una draw call, e un solo
  // corpo statico composto per i tronchi, contro cui ci si schianta.
  const trees = data.trees ?? [];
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
      mtx.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, r * 6.28), sc);
      mesh.setMatrixAt(i, mtx);
      mesh.setColorAt(i, c.set(GREENS[i % GREENS.length]));
    });
    mesh.castShadow = true;
    scene.add(mesh);
    trunk.dispose(); crown.dispose();
    world.createStaticCompound(trees.map(([x, z]) => ({ x, y: 1.5, z, hx: 0.25, hy: 1.5, hz: 0.25 })));
  }

  // Partenza: a metà del tratto più lungo di Via Fardella, rivolti lungo la strada.
  const fardella = data.roads.filter((r) => r.name.includes('Fardella') && r.pts.length > 1)
    .sort((a, b) => b.pts.length - a.pts.length)[0] ?? data.roads[0];
  const m = Math.floor((fardella.pts.length - 1) / 2);
  const [x0, z0] = fardella.pts[m], [x1, z1] = fardella.pts[m + 1];
  return { x: x0, z: z0, heading: Math.atan2(-(z1 - z0), x1 - x0) };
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

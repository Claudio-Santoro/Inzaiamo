// Dati OSM (già in metri locali, vedi scripts/fetch-osm.mjs) → strade a nastro + edifici estrusi, ciascuno in UNA mesh.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Pt = [number, number];
export type CityData = {
  roads: { name: string; w: number; pts: Pt[] }[];
  buildings: { h: number; pts: Pt[] }[];
  trees?: Pt[];
};

const FACADES = ['#e2d2b3', '#d6c09b', '#ecdfc8', '#cdb38a', '#e8d9bd', '#c7a982']; // intonaci e tufo trapanesi

export function buildCity(data: CityData, scene: THREE.Scene, world: any) {
  // Terreno: Trapani è piatta, quindi un solo piano fa da suolo anche per la fisica.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: '#8a8670' }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  world.createStaticBox({ x: 0, y: -0.5, z: 0, hx: 3000, hy: 0.5, hz: 3000 });

  // Strade: per ogni punto della polilinea, due vertici spostati di ±w/2 sulla normale media.
  const pos: number[] = [], idx: number[] = [];
  const corners = new Map<string, { roads: number; pts: Pt[] }>(); // per nodo: i bordi dei nastri che ci passano
  for (const r of data.roads) {
    const base = pos.length / 3, n = r.pts.length;
    for (let i = 0; i < n; i++) {
      const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * r.w * 0.5, nz = (dx / len) * r.w * 0.5;
      const [x, z] = r.pts[i];
      pos.push(x + nx, 0.03, z + nz, x - nx, 0.03, z - nz);
      const c = corners.get(r.pts[i].join()) ?? { roads: 0, pts: [] };
      c.roads++; c.pts.push([x + nx, z + nz], [x - nx, z - nz]);
      corners.set(r.pts[i].join(), c);
      if (i > 0) { const k = base + (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  // Incroci: dove si toccano due o più strade, il guscio convesso dei loro bordi chiude i buchi tra i nastri.
  for (const { roads, pts } of corners.values()) {
    if (roads < 2) continue;
    const hull = convexHull(pts), base = pos.length / 3;
    for (const [x, z] of hull) pos.push(x, 0.03, z);
    for (let k = 1; k < hull.length - 1; k++) idx.push(base, base + k + 1, base + k);
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  const roads = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ color: '#3b3d42', roughness: 0.85, side: THREE.DoubleSide }));
  roads.receiveShadow = true;
  scene.add(roads);

  // Edifici: ExtrudeGeometry triangola anche il tetto; il colore per-edificio sta nei vertici.
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  data.buildings.forEach((b, i) => {
    if (b.pts.length < 3) return;
    const shape = new THREE.Shape(b.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    c.set(FACADES[i % FACADES.length]);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(() => [c.r, c.g, c.b]), 3));
    parts.push(g);
  });
  const bGeo = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  const buildings = new THREE.Mesh(bGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  buildings.castShadow = buildings.receiveShadow = true;
  scene.add(buildings);

  // Collisioni edifici: una sola mesh statica con la stessa geometria che si vede.
  const v = bGeo.getAttribute('position').array as Float32Array;
  world.createStaticMeshQueued({ key: 'edifici', positions: v, indices: Uint32Array.from({ length: v.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });
  world.pumpMeshQueue(1);

  // Alberi (filari di Via Fardella e alberi singoli OSM): una InstancedMesh, cioè una draw call, e un solo
  // corpo statico composto per i tronchi, contro cui ci si schianta.
  const trees = data.trees ?? [];
  if (trees.length) {
    const trunk = new THREE.CylinderGeometry(0.16, 0.22, 2.4, 6).translate(0, 1.2, 0);
    const crown = new THREE.IcosahedronGeometry(1.8, 0).scale(1, 0.85, 1).translate(0, 3.5, 0);
    paint(trunk, '#6e5238'); paint(crown, '#ffffff'); // la chioma prende il verde dall'instanceColor
    const geo = mergeGeometries([trunk.toNonIndexed(), crown.toNonIndexed()])!;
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

// Guscio convesso (monotone chain); restituisce i punti in senso antiorario nel piano x-z.
function convexHull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [], hi: Pt[] = [];
  for (const q of p) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (hi.length > 1 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

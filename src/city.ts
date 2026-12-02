// Dati OSM (già in metri locali, vedi scripts/fetch-osm.mjs) → strade a nastro + edifici estrusi, ciascuno in UNA mesh.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER_T from '@dimforge/rapier3d-compat';

type Pt = [number, number];
export type CityData = {
  roads: { name: string; w: number; pts: Pt[] }[];
  buildings: { h: number; pts: Pt[] }[];
};

const FACADES = ['#e2d2b3', '#d6c09b', '#ecdfc8', '#cdb38a', '#e8d9bd', '#c7a982']; // intonaci e tufo trapanesi

export function buildCity(data: CityData, scene: THREE.Scene, world: RAPIER_T.World, R: typeof RAPIER_T) {
  // Terreno: Trapani è piatta, quindi un solo piano fa da suolo anche per la fisica.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: '#8a8670' }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  world.createCollider(R.ColliderDesc.cuboid(3000, 0.5, 3000).setTranslation(0, -0.5, 0).setFriction(1));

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

  // Collisioni edifici: un solo trimesh statico con la stessa geometria che si vede.
  const v = bGeo.getAttribute('position').array as Float32Array;
  world.createCollider(R.ColliderDesc.trimesh(v, Uint32Array.from({ length: v.length / 3 }, (_, i) => i)));

  // Partenza: a metà del tratto più lungo di Via Fardella, rivolti lungo la strada.
  const fardella = data.roads.filter((r) => r.name.includes('Fardella') && r.pts.length > 1)
    .sort((a, b) => b.pts.length - a.pts.length)[0] ?? data.roads[0];
  const m = Math.floor((fardella.pts.length - 1) / 2);
  const [x0, z0] = fardella.pts[m], [x1, z1] = fardella.pts[m + 1];
  return { x: x0, z: z0, heading: Math.atan2(-(z1 - z0), x1 - x0) };
}

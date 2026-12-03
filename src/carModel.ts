// Auto del giocatore: berlinetta procedurale di disegno originale (nessun marchio). Profilo laterale estruso e smussato,
// cupola di vetro più stretta, tetto in tinta, fari, fanali, paraurti e cerchi. Origine al centro della scocca come la
// vecchia scatola 1,9 × 0,8 × 4,2 (le ruote le posa il kit), muso verso +z.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const W = 1.84; // larghezza della scocca

// Estrude un profilo (x = lunghezza, y = altezza) largo `w`, centrato, con la lunghezza lungo z.
function profile(pts: [number, number][], w: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))),
    { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  return g.translate(0, 0, -(w - bevel * 2) / 2).rotateY(-Math.PI / 2);
}

export function buildCarMesh(paint: string) {
  const body = profile([[-2.08, -0.32], [2.02, -0.32], [2.12, -0.12], [2.06, 0.1], [1.75, 0.22], [0.75, 0.34], [-1.6, 0.4], [-2.02, 0.34], [-2.12, 0.05]], W, 0.07);
  const glass = profile([[0.72, 0.33], [0.12, 0.74], [-0.9, 0.76], [-1.62, 0.39]], W - 0.24, 0.05);
  const roof = profile([[0.1, 0.74], [0.18, 0.79], [-0.88, 0.81], [-0.95, 0.76]], W - 0.3, 0.03);
  const bumpers = mergeGeometries([
    new THREE.BoxGeometry(W - 0.1, 0.16, 0.18).translate(0, -0.26, 2.05).toNonIndexed(),
    new THREE.BoxGeometry(W - 0.1, 0.16, 0.18).translate(0, -0.26, -2.06).toNonIndexed(),
    new THREE.BoxGeometry(W + 0.02, 0.1, 2.5).translate(0, -0.3, 0).toNonIndexed(), // minigonne
    new THREE.BoxGeometry(0.8, 0.12, 0.05).translate(0, -0.06, 2.12).toNonIndexed(), // mascherina
    new THREE.BoxGeometry(W - 0.2, 0.2, 0.05).translate(0, 0.2, -2.13).toNonIndexed(), // fascia scura dei fanali
  ])!;
  const lamps = (z: number, y: number) => [-1, 1].map((s) => new THREE.BoxGeometry(0.42, 0.11, 0.06).translate(s * 0.62, y, z).toNonIndexed());

  const mesh = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = true; mesh.add(o); return o; };
  const paintMat = new THREE.MeshStandardMaterial({ color: paint, metalness: 0.55, roughness: 0.28 });
  add(body, paintMat);
  add(roof, paintMat);
  add(glass, new THREE.MeshStandardMaterial({ color: '#141a22', metalness: 0.2, roughness: 0.06 }));
  add(bumpers, new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.7 }));
  add(mergeGeometries(lamps(2.13, 0.06))!, new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff3cc', emissiveIntensity: 1.2 }));
  add(mergeGeometries(lamps(-2.16, 0.2))!, new THREE.MeshStandardMaterial({ color: '#ff3b2f', emissive: '#ff1a10', emissiveIntensity: 2 }));
  return mesh;
}

/** Ruota: gomma + cerchio a cinque razze, asse lungo x (come la ruota del kit). */
export function buildWheel(radius: number, width: number) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.85 }));
  const rimMat = new THREE.MeshStandardMaterial({ color: '#c9ccd1', metalness: 0.8, roughness: 0.25 });
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width + 0.02, 16).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: 0.5, roughness: 0.4 }));
  const spokes = new THREE.Mesh(mergeGeometries([0, 1, 2, 3, 4].map((k) =>
    new THREE.BoxGeometry(width + 0.05, radius * 1.22, 0.08).translate(0, radius * 0.0, 0).rotateX((k * Math.PI * 2) / 5).toNonIndexed()))!, rimMat);
  tyre.castShadow = true;
  g.add(tyre, dish, spokes);
  return g;
}

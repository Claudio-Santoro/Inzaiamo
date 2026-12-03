// Fondali lontani: il monte di Erice (dal rilievo vero, terrain.ts) a est e le Egadi a ovest, oltre il piano lontano della camera (2,5 km). Ogni rilievo è
// scalato attorno alla camera (k < 1) a ogni frame: da lì l'immagine è identica a quella vera, parallasse compresa,
// ma tutto sta dentro il piano lontano. Si disegnano per primi e senza profondità: la città passa sempre davanti.
// Le Egadi sono forme procedurali dalle quote OSM (picchi); il monte di Erice arriva già fatto come mesh.
import * as THREE from 'three/webgpu';

type Hill = { x: number; z: number; r: number; h: number; steep?: number; west?: number; bumps?: [number, number, number, number][] };
// Coordinate di gioco (m, x est, z = -nord) dalle stesse costanti di scripts/fetch-osm.mjs.
const HILLS: Hill[] = [
  { x: -17100, z: 9900, r: 4200, h: 300, steep: 2.2 }, // Favignana
  { x: -16200, z: 3260, r: 2400, h: 278, steep: 1.6 }, // Levanzo
  { x: -40800, z: 5490, r: 3300, h: 686, steep: 1.3 }, // Marettimo
];
const HAZE = new THREE.Color('#b7cddd'); // come la foschia di sky.ts

export function createBackdrop(scene: THREE.Scene, extra: THREE.Mesh | null = null) {
  const meshes = HILLS.map((hill) => {
    const g = hillGeometry(hill);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false, flatShading: true }));
    m.matrixAutoUpdate = false;
    m.renderOrder = -1; // dopo il cielo, prima di tutto il resto
    m.material.depthTest = m.material.depthWrite = false;
    m.frustumCulled = false;
    scene.add(m);
    return { m, hill };
  });
  if (extra) { // monte vero: stesso trattamento, centro e raggio dalla sua sfera
    extra.geometry.computeBoundingSphere();
    const { center, radius } = extra.geometry.boundingSphere!;
    extra.matrixAutoUpdate = false; extra.renderOrder = -1; extra.frustumCulled = false;
    (extra.material as THREE.Material).depthTest = (extra.material as THREE.Material).depthWrite = false;
    scene.add(extra);
    meshes.push({ m: extra as any, hill: { x: center.x, z: center.z, r: radius, h: 0 } });
  }
  const s = new THREE.Matrix4(), t = new THREE.Vector3();
  return {
    /** Ogni frame, con la posizione della camera. */
    update(cam: THREE.Vector3) {
      for (const { m, hill } of meshes) {
        const d = Math.hypot(hill.x - cam.x, hill.z - cam.z) + hill.r;
        const k = Math.min(1, 2200 / d);
        // p' = cam + k (p - cam)
        t.copy(cam).multiplyScalar(1 - k);
        m.matrix.copy(s.makeScale(k, k, k)).setPosition(t);
        m.matrixWorldNeedsUpdate = true;
      }
    },
  };
}

function hillGeometry({ x, z, r, h, steep = 1.5, west = 1, bumps = [] }: Hill) {
  const RINGS = 40, SECT = 96, pos: number[] = [], col: number[] = [], idx: number[] = [];
  const rock = new THREE.Color('#7d8466'), scrub = new THREE.Color('#5f6b47'), top = new THREE.Color('#c9b896'), c = new THREE.Color();
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < SECT; j++) {
    const a = (j / SECT) * Math.PI * 2, f = i / RINGS;
    const px = x + Math.cos(a) * r * f, pz = z + Math.sin(a) * r * f;
    // il lato ovest (verso Trapani) si accorcia: pendio più ripido
    const span = Math.cos(a) < 0 ? 1 - (1 - 1 / west) * -Math.cos(a) : 1;
    const ff = Math.min(1, f / span);
    let y = h * Math.pow(Math.max(0, 1 - ff), steep);
    y *= 1 + 0.08 * Math.sin(a * 5 + f * 9) + 0.05 * Math.sin(a * 13 - f * 17); // creste e valloni
    for (const [bx, bz, br, bh] of bumps) y = Math.max(y, bh * Math.exp(-((px - bx) ** 2 + (pz - bz) ** 2) / (br * br)));
    if (f >= 1) y = -20;
    pos.push(px, y, pz);
    // colore: macchia in basso, roccia in alto, il paese (Erice) chiaro sulla cima; poi la foschia dell'aria
    c.copy(scrub).lerp(rock, Math.min(1, y / (h * 0.8)));
    if (h > 700 && y > h * 0.93) c.copy(top);
    c.lerp(HAZE, 0.35);
    col.push(c.r, c.g, c.b);
    if (i < RINGS) {
      const a0 = i * SECT + j, a1 = i * SECT + ((j + 1) % SECT), b0 = a0 + SECT, b1 = a1 + SECT;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

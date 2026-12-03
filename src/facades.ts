// Facciate procedurali (TSL): finestre, persiane, davanzali, negozi al piano terra, cornicione e zoccolo, disegnati
// nello shader dalle coordinate in metri delle pareti. Niente texture da scaricare e niente triangoli in più.
// ExtrudeGeometry dà alle pareti uv = (coordinata orizzontale in metri, 1 - altezza dalla base in metri).
import * as THREE from 'three/webgpu';
import { attribute, uv, float, vec2, vec3, color, floor, fract, sin, dot, step, mix, abs, normalLocal, smoothstep } from 'three/tsl';

const FLOOR = 3.2; // altezza di un piano (m), la stessa di scripts/fetch-osm.mjs
const BAY = 3.6; // passo delle finestre (m)

type N = any; // nodi TSL: i tipi di three/tsl non aiutano qui
const rnd = (v: N) => fract(sin(dot(v, vec2(12.9898, 78.233))).mul(43758.5453));
const inside = (p: N, x0: N, x1: N, y0: N, y1: N) =>
  step(x0, p.x).mul(step(p.x, x1)).mul(step(y0, p.y)).mul(step(p.y, y1));

/** Materiale degli edifici: vuole gli attributi `color` (intonaco), `bh` (altezza dell'edificio) e `seed` (0-1). */
export function facadeMaterial() {
  const base = attribute('color', 'vec3'), bh = attribute('bh', 'float'), seed = attribute('seed', 'float');
  const h = float(1).sub(uv().y), u = uv().x; // metri: altezza dalla base e posizione lungo la parete
  const wall = step(abs(normalLocal.y), 0.5);

  const level = floor(h.div(FLOOR)), bay = floor(u.div(BAY));
  const p = vec2(fract(u.div(BAY)).mul(BAY), fract(h.div(FLOOR)).mul(FLOOR)); // punto dentro la campata
  // Ingressi dell'hash interi: l'attributo seed interpolato varia di pochissimo da pixel a pixel e l'hash lo
  // amplificherebbe in rumore (ogni pixel a caso vetro o persiana).
  const id = floor(seed.mul(97).add(0.5));
  const r = rnd(vec2(bay.add(id.mul(31)), level.add(id)));
  const top = floor(bh.sub(3.05).div(FLOOR)); // ultimo piano la cui finestra (fino a 2,6 m) sta sotto il cornicione
  const ground = step(level, 0.5);
  const upper = step(1, level).mul(step(level, top));

  // Balconi (palazzine del dopoguerra): soletta, ringhiera e porta-finestra; l'ombra della soletta cade sul piano sotto.
  // Circa due edifici su tre li hanno, e lì due campate su tre. Disegnati, non modellati: a 100 km/h bastano.
  const balcBld = step(id, 64);
  const r2 = rnd(vec2(bay.add(id.mul(7)), level.mul(3).add(id)));
  const r2up = rnd(vec2(bay.add(id.mul(7)), level.add(1).mul(3).add(id)));
  const balc = upper.mul(balcBld).mul(step(0.33, r2));
  const balcAbove = step(1, level.add(1)).mul(step(level.add(1), top)).mul(balcBld).mul(step(0.33, r2up));
  const slab = balc.mul(inside(p, 0.45, 3.15, 0, 0.18));
  const rail = balc.mul(inside(p, 0.45, 3.15, 0.18, 1.12));
  const railBar = rail.mul(step(0.62, fract(p.x.mul(7))).add(step(1.04, p.y)).min(1));
  const slabShade = balcAbove.mul(inside(p, 0.45, 3.15, FLOOR - 0.45, FLOOR));

  // Borgo medievale (Erice, seed ≥ 2): al piano terra porte e finestre invece di vetrine e saracinesche.
  const borgo = step(1.5, seed);
  const shop = ground.mul(inside(p, 0.45, 3.15, 0, 2.75)).mul(float(1).sub(borgo));
  const win = upper.add(ground.mul(borgo)).min(1).mul(inside(p, 1.15, 2.45, mix(float(0.85), float(0.18), balc), 2.6));
  const sill = upper.mul(float(1).sub(balc)).mul(inside(p, 1, 2.6, 0.72, 0.85));
  const cornice = step(bh.sub(0.45), h);
  const plinth = step(h, 0.4).mul(float(1).sub(shop));

  // Persiane alla trapanese, verdi o marroni per edificio; chiuse in circa metà delle finestre.
  const shutter = mix(color('#4d6a4b'), color('#6e4b33'), step(58, id));
  const glass = color('#1d242c');
  const winCol = mix(glass, shutter.mul(float(0.85).add(r.mul(0.3))), step(0.5, r));
  // Negozi: vetrina scura o saracinesca a lamelle.
  const roll = color('#8a8b8a').mul(float(0.8).add(step(0.5, fract(p.y.mul(7))).mul(0.2)));
  const shopCol = mix(glass, roll, step(0.55, r));

  let wallCol: N = base;
  wallCol = mix(wallCol, base.mul(0.72), plinth);
  wallCol = mix(wallCol, base.mul(1.12), cornice);
  wallCol = mix(wallCol, vec3(0.86, 0.83, 0.77), sill);
  wallCol = mix(wallCol, winCol, win);
  wallCol = mix(wallCol, wallCol.mul(0.6), slabShade);
  wallCol = mix(wallCol, vec3(0.13, 0.13, 0.14), railBar);
  wallCol = mix(wallCol, vec3(0.8, 0.78, 0.74), slab);
  wallCol = mix(wallCol, shopCol, shop);
  // Conci di pietra irregolari: corsi da 45 cm, giunti sfalsati ogni 0,6-1,1 m, tono che varia da concio a concio.
  const course = floor(h.div(0.45)), shift = course.mul(0.53), len = float(0.6).add(rnd(vec2(course, id)).mul(0.5));
  const block = floor(u.add(shift).div(len));
  const joint = step(0.94, fract(h.div(0.45))).add(step(0.96, fract(u.add(shift).div(len)))).min(1);
  const stone = borgo.mul(float(1).sub(win));
  wallCol = mix(wallCol, wallCol.mul(float(0.88).add(rnd(vec2(block, course.add(id))).mul(0.2))), stone);
  wallCol = mix(wallCol, wallCol.mul(0.82), stone.mul(joint));
  const roofCol = mix(base.mul(0.8), color('#9d9586'), 0.5); // terrazze piatte

  // seed < 0: monumento in pietra, niente finestre né negozi (Torre di Ligny)
  wallCol = mix(wallCol, base, step(seed, -0.5));
  // Occlusione cotta (ticket 15): il piede del muro, dove arriva meno cielo e rimbalza l'asfalto, è più scuro; i piani
  // bassi di una via stretta vedono meno cielo di quelli alti. Gratis: dipende solo dall'altezza sulla parete.
  wallCol = wallCol.mul(mix(float(0.6), float(1), smoothstep(0, 1.6, h))).mul(mix(float(0.86), float(1), smoothstep(0, 12, h)));
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  m.colorNode = mix(roofCol, wallCol, wall);
  const isGlass = wall.mul(win.mul(step(r, 0.5)).add(shop.mul(step(r, 0.55))));
  m.roughnessNode = mix(float(0.9), float(0.3), isGlass); // i vetri riflettono il cielo
  return m;
}

/** Attributi per-edificio da aggiungere alla geometria estrusa prima di unirla alle altre. */
export function tagBuilding(g: THREE.BufferGeometry, facade: THREE.Color, height: number, seed: number) {
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3), bh = new Float32Array(n).fill(height), sd = new Float32Array(n).fill(seed);
  for (let i = 0; i < n; i++) col.set([facade.r, facade.g, facade.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('bh', new THREE.BufferAttribute(bh, 1));
  g.setAttribute('seed', new THREE.BufferAttribute(sd, 1));
}

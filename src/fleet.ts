// Flotta (ticket 43): le auto di traffico, sosta e rivali. Quattro sagome di disegno originale (nessun marchio):
// berlina, utilitaria, SUV e furgone, costruite con la STESSA topologia (stessi triangoli nello stesso ordine). Così la
// sagoma si sceglie per istanza e tutte restano UNA chiamata di disegno, come la berlinetta di prima:
//   - InstancedMesh (traffico, rivali): morph per istanza di three (setMorphAt), d1-d3 come morph relativi;
//   - BatchedMesh (sosta, statica): attributi d1-d3 scelti nello shader dal colore d'istanza (w = sagoma·8 + angolo).
// Vernice = colore d'istanza solo sulla carrozzeria (attributo `paint`); vetri, gomme, cerchi, targhe e fanali tengono
// il loro colore. Fari e fanali emissivi: accesi di sera col cielo (setFleetLights), spenti per le auto in sosta.
import * as THREE from 'three/webgpu';
import { attribute, cos, float, floor, max, mix, positionLocal, select, sin, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';

type P = [number, number]; // profilo laterale: u = avanti (z), v = su (y); suolo a v = −0,60
type V = [number, number, number];
type Shape = { L: number; w: number; sill: number; nose: number; hood: P; belt: P; rise?: P; deck: P; tail: number; roofF: number; roofR: number; roofY: number; r: number; wf: number; wr: number; tl: number };
const GROUND = -0.6;
const SHAPES: Shape[] = [
  // 0 berlina 4,5 × 1,80 × 1,45 m, tre volumi
  { L: 4.5, w: 1.80, sill: -0.40, nose: 0.06, hood: [1.0, 0.25], belt: [-1.32, 0.31], deck: [-2.17, 0.29], tail: 0.12, roofF: 0.22, roofR: -0.88, roofY: 0.85, r: 0.32, wf: 1.38, wr: -1.36, tl: 0.02 },
  // 1 utilitaria 3,7 × 1,66 × 1,50 m, coda tronca
  { L: 3.7, w: 1.66, sill: -0.38, nose: 0.03, hood: [1.12, 0.23], belt: [-1.64, 0.46], deck: [-1.85, 0.40], tail: 0.24, roofF: 0.42, roofR: -1.58, roofY: 0.90, r: 0.29, wf: 1.22, wr: -1.20, tl: 0.20 },
  // 2 SUV 4,5 × 1,86 × 1,70 m, alto da terra
  { L: 4.5, w: 1.86, sill: -0.22, nose: 0.28, hood: [1.05, 0.47], belt: [-1.98, 0.56], deck: [-2.18, 0.58], tail: 0.42, roofF: 0.28, roofR: -1.96, roofY: 1.10, r: 0.36, wf: 1.36, wr: -1.36, tl: 0.30 },
  // 3 furgone 4,9 × 1,96 × 2,02 m, cabina e vano di carico
  { L: 4.9, w: 1.96, sill: -0.30, nose: 0.20, hood: [1.82, 0.48], belt: [0.56, 0.48], rise: [0.56, 1.42], deck: [-2.42, 1.42], tail: 1.32, roofF: 1.16, roofR: 0.60, roofY: 1.32, r: 0.33, wf: 1.62, wr: -1.56, tl: 0.42 },
];
export type FleetShape = 0 | 1 | 2 | 3;
/** Mezze misure per la fisica (in altezza resta la scatola di prima, ±0,6 m dal centro). */
export const FLEET_BOX = SHAPES.map((s) => ({ hx: s.w / 2 - 0.02, hz: s.L / 2 - 0.04 }));
/** Sagome di traffico e sosta, ripetute: utilitarie e berline come in una città italiana, pochi furgoni. */
export const FLEET_MIX: FleetShape[] = [1, 0, 1, 2, 0, 1, 3, 2, 1, 0];

const lin = (hex: string): V => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const C = { paint: lin('#ffffff'), glass: lin('#141a22'), trim: lin('#1b1d21'), tyre: lin('#141414'), rim: lin('#9a9ea4'), plate: lin('#e4e4de'), head: lin('#d9d8cf'), tailL: lin('#8a1410') };
const HEAD: V = [1, 0.92, 0.72], TAIL: V = [1, 0.08, 0.04], OFF: V = [0, 0, 0];

// flips: il verso dei triangoli lo decide la berlina e vale per tutte (stessa topologia anche nel winding); `bad` conta
// i triangoli che in un'altra sagoma guarderebbero dalla parte sbagliata (profilo non valido: deve restare 0).
const area = (p: P[]) => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0);
const ccw = (p: P[]) => (area(p) < 0 ? p.slice().reverse() : p);
/** Profilo rientrato di b (bisettrici, al massimo 3b sugli spigoli vivi). */
function inset(pts: P[], b: number) {
  const n = pts.length;
  return pts.map((p, i) => {
    const [pu, pv] = pts[(i + n - 1) % n], [nu, nv] = pts[(i + 1) % n];
    let e1u = p[0] - pu, e1v = p[1] - pv, e2u = nu - p[0], e2v = nv - p[1];
    const l1 = Math.hypot(e1u, e1v), l2 = Math.hypot(e2u, e2v); e1u /= l1; e1v /= l1; e2u /= l2; e2v /= l2;
    const n1: P = [-e1v, e1u], n2: P = [-e2v, e2u], k = Math.min(3, 1 / Math.max(0.33, (1 + n1[0] * n2[0] + n1[1] * n2[1]) / 2));
    return [p[0] + ((n1[0] + n2[0]) / 2) * b * k, p[1] + ((n1[1] + n2[1]) / 2) * b * k] as P;
  });
}

function build(s: Shape, flips: boolean[] = []) {
  const pos: number[] = [], col: number[] = [], lamp: number[] = [], paint: number[] = [], own = !flips.length;
  let t = 0, bad = 0; const badAt: number[] = [];
  let c = C.paint, lp = OFF, pt = 1;
  const set = (cc: V, p = 0, l = OFF) => { c = cc; pt = p; lp = l; };
  // triangolo con la faccia rivolta verso `out` (le normali vengono dalle derivate: flatShading)
  const tri = (a: V, b: V, d: V, out: V) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const want = (uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2] < 0;
    if (own) flips.push(want); else if (flips[t] !== want) { bad++; badAt.push(t); }
    const flip = flips[t++];
    pos.push(...a, ...(flip ? d : b), ...(flip ? b : d));
    for (let k = 0; k < 3; k++) { col.push(...c); lamp.push(...lp); paint.push(pt); }
  };
  const quad = (a: V, b: V, d: V, e: V, out: V) => { tri(a, b, d, out); tri(a, d, e, out); };
  // prisma smussato da un profilo antiorario: facce laterali a ±w/2 sull'anello rientrato di b, smusso, fianco
  const prism = (src: P[], w: number, b: number, fan: P) => {
    const pts = ccw(src), n = pts.length, ins = inset(pts, b);
    for (const sx of [1, -1]) {
      const x0 = (sx * w) / 2, x1 = sx * (w / 2 - b);
      for (let i = 0; i < n; i++) {
        const a = ins[i], d = ins[(i + 1) % n];
        tri([x0, fan[1], fan[0]], [x0, a[1], a[0]], [x0, d[1], d[0]], [sx, 0, 0]);
        const p = pts[i], q = pts[(i + 1) % n], ou = q[1] - p[1], ov = -(q[0] - p[0]); // normale esterna del bordo
        quad([x0, a[1], a[0]], [x0, d[1], d[0]], [x1, q[1], q[0]], [x1, p[1], p[0]], [sx, ov, ou]);
      }
    }
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], h = w / 2 - b;
      quad([h, p[1], p[0]], [h, q[1], q[0]], [-h, q[1], q[0]], [-h, p[1], p[0]], [0, -(q[0] - p[0]), q[1] - p[1]]);
    }
  };
  const box = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
    const X = [cx - sx / 2, cx + sx / 2], Y = [cy - sy / 2, cy + sy / 2], Z = [cz - sz / 2, cz + sz / 2];
    const v = (i: number, j: number, k: number): V => [X[i], Y[j], Z[k]];
    quad(v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1), [1, 0, 0]); quad(v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1), [-1, 0, 0]);
    quad(v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1), [0, 1, 0]); quad(v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1), [0, -1, 0]);
    quad(v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1), [0, 0, 1]); quad(v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0), [0, 0, -1]);
  };
  // ruota: gomma a 10 lati (asse x) e cerchio sulla faccia esterna
  const wheel = (x: number, z: number) => {
    const y = GROUND + s.r, hw = 0.11, out = Math.sign(x), N = 10;
    const ring = (rr: number, xx: number) => Array.from({ length: N }, (_, i): V => [xx, y + rr * Math.cos((i / N) * Math.PI * 2), z + rr * Math.sin((i / N) * Math.PI * 2)]);
    const a = ring(s.r, x - hw), b = ring(s.r, x + hw), rim = ring(s.r * 0.62, x + out * (hw + 0.005));
    set(C.tyre);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, mid = (p: V, q: V): V => [0, (p[1] + q[1]) / 2 - y, (p[2] + q[2]) / 2 - z];
      quad(a[i], a[j], b[j], b[i], mid(a[i], a[j]));
      tri([x - hw, y, z], a[i], a[j], [-1, 0, 0]); tri([x + hw, y, z], b[i], b[j], [1, 0, 0]);
    }
    set(C.rim);
    for (let i = 0; i < N; i++) tri([x + out * (hw + 0.005), y, z], rim[i], rim[(i + 1) % N], [out, 0, 0]);
  };

  const F = s.L / 2, R = -s.L / 2, w = s.w, mid: P = [(s.belt[0] + s.deck[0]) / 2, (s.belt[1] + s.deck[1]) / 2];
  const body: P[] = [[R + 0.08, s.sill], [F - 0.08, s.sill], [F, s.sill + 0.14], [F, s.nose], s.hood, s.belt, s.rise ?? mid, s.deck, [R, s.tail], [R, s.sill + 0.14]];
  set(C.paint, 1);
  prism(body, w, 0.07, [0, (s.sill + Math.min(s.hood[1], s.belt[1])) / 2]);
  // abitacolo in vernice (montanti e tetto), finestrini laterali incassati, parabrezza e lunotto appena sporgenti
  const wg = w - 0.2, A: P = [s.hood[0] - 0.03, s.hood[1] + 0.005], B: P = [s.roofF, s.roofY], Cr: P = [s.roofR, s.roofY], D: P = [s.belt[0] + 0.03, s.belt[1] + 0.005];
  const cab: P[] = [A, B, Cr, D], cabMid: P = [(s.roofF + s.roofR) / 2, (s.hood[1] + s.roofY) / 2];
  prism(cab, wg, 0.05, cabMid);
  const pane = (p: P, q: P) => { // lastra lungo il lato p→q dell'abitacolo, spostata in fuori di 1 cm
    const du = q[0] - p[0], dv = q[1] - p[1], l = Math.hypot(du, dv), tu = du / l, tv = dv / l, nu = tv, nv = -tu, e = 0.05;
    const a: P = [p[0] + tu * e, p[1] + tv * e], b: P = [q[0] - tu * e, q[1] - tv * e];
    prism([a, b, [b[0] + nu * 0.012, b[1] + nv * 0.012], [a[0] + nu * 0.012, a[1] + nv * 0.012]], wg - 0.16, 0.004, [(a[0] + b[0]) / 2 + nu * 0.006, (a[1] + b[1]) / 2 + nv * 0.006]);
  };
  set(C.glass);
  prism(inset(cab, 0.07), wg + 0.014, 0.005, cabMid); // finestrini
  pane(A, B); pane(Cr, D); // parabrezza, lunotto
  set(C.paint, 1);
  box(0, (s.belt[1] + s.roofY) / 2, (s.roofF + s.roofR) / 2 + 0.05, wg + 0.03, s.roofY - s.belt[1] - 0.04, 0.08); // montante centrale
  box(w / 2 + 0.05, s.hood[1] + 0.12, s.hood[0] - 0.14, 0.12, 0.09, 0.15); box(-w / 2 - 0.05, s.hood[1] + 0.12, s.hood[0] - 0.14, 0.12, 0.09, 0.15); // specchi
  set(C.trim);
  box(0, s.sill + 0.1, F - 0.03, w - 0.06, 0.2, 0.14); box(0, s.sill + 0.1, R + 0.03, w - 0.06, 0.2, 0.14); // paraurti
  box(0, s.sill + 0.02, 0, w + 0.01, 0.08, s.L * 0.52); // minigonne
  box(0, s.nose - 0.11, F + 0.005, w * 0.38, 0.11, 0.03); // mascherina
  set(C.plate);
  box(0, s.sill + 0.27, F + 0.01, 0.5, 0.11, 0.02); box(0, s.sill + 0.27, R - 0.01, 0.5, 0.11, 0.02); // targhe (vuote)
  set(C.head, 0, HEAD);
  for (const sx of [1, -1]) box(sx * (w / 2 - 0.26), s.nose - 0.08, F + 0.005, 0.34, 0.11, 0.04);
  set(C.tailL, 0, TAIL);
  for (const sx of [1, -1]) box(sx * (w / 2 - 0.17), s.tl, R - 0.005, 0.28, 0.13, 0.04);
  for (const [x, z] of [[w / 2 - 0.16, s.wf], [-(w / 2 - 0.16), s.wf], [w / 2 - 0.16, s.wr], [-(w / 2 - 0.16), s.wr]]) wheel(x, z);
  return { pos: new Float32Array(pos), col: new Float32Array(col), lamp: new Float32Array(lamp), paint: new Float32Array(paint), flips, bad, badAt };
}

const BUILT: ReturnType<typeof build>[] = [];
for (const s of SHAPES) BUILT.push(build(s, BUILT[0]?.flips));
/** Controllo: triangoli rovesciati per sagoma (devono essere tutti 0) e triangoli per auto. */
export const FLEET_CHECK = { bad: BUILT.map((b) => b.bad), at: BUILT.map((b) => b.badAt), tris: BUILT[0].pos.length / 9 };
console.assert(FLEET_CHECK.bad.every((n) => n === 0), 'flotta: triangoli rovesciati', FLEET_CHECK.bad);
const DELTAS = BUILT.slice(1).map((b) => b.pos.map((v, i) => v - BUILT[0].pos[i]));

/** Geometria della flotta (berlina; le altre sagome come scarti d1-d3): morph per InstancedMesh, attributi per BatchedMesh. */
export function fleetGeometry(kind: 'instanced' | 'batched') {
  const g = new THREE.BufferGeometry(), b = BUILT[0];
  g.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(), 3));
  g.setAttribute('color', new THREE.BufferAttribute(b.col, 3));
  g.setAttribute('lamp', new THREE.BufferAttribute(b.lamp, 3));
  g.setAttribute('paint', new THREE.BufferAttribute(b.paint, 1));
  g.computeVertexNormals();
  if (kind === 'instanced') { g.morphAttributes.position = DELTAS.map((d) => new THREE.BufferAttribute(d, 3)); g.morphTargetsRelative = true; }
  else DELTAS.forEach((d, i) => g.setAttribute(`d${i + 1}`, new THREE.BufferAttribute(d, 3)));
  // la sfera di culling deve contenere anche il furgone (più alto e più lungo della berlina)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 2.75);
  return g;
}

const lights = uniform(0);
/** Fari accesi (0 giorno … 1 notte), dal cielo: stesso valore degli aloni dei lampioni. */
export const setFleetLights = (n: number) => { lights.value = n; };

/** Materiale della flotta: lit = fari che si accendono di sera (traffico, rivali), altrimenti spenti (sosta). */
export function fleetMaterial(kind: 'instanced' | 'batched', lit: boolean) {
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.34, flatShading: true });
  const bc = varyingProperty('vec4', 'vBatchColor'), inst = kind === 'batched' ? bc.rgb : varyingProperty('vec3', 'vInstanceColor');
  // three moltiplica sempre per il colore d'istanza: fuori dalla carrozzeria lo si annulla prima
  m.colorNode = vec4(mix(vec3(1).div(max(inst, vec3(0.03))), vec3(1), attribute('paint', 'float')), 1);
  // di giorno le lenti si vedono appena; di sera si accendono (traffico, rivali) o si spengono (sosta)
  m.emissiveNode = attribute('lamp', 'vec3').mul(lit ? float(0.3).add(lights.mul(2.4)) : float(0.25).mul(float(1).sub(lights)));
  if (kind === 'batched') {
    const k = floor(bc.w.div(8)), a = bc.w.sub(k.mul(8));
    const d = select(k.equal(1), attribute('d1', 'vec3'), select(k.equal(2), attribute('d2', 'vec3'), select(k.equal(3), attribute('d3', 'vec3'), vec3(0))));
    m.positionNode = positionLocal.add(vec3(d.x.mul(cos(a)).add(d.z.mul(sin(a))), d.y, d.z.mul(cos(a)).sub(d.x.mul(sin(a)))));
  }
  return m;
}
/** Colore d'istanza per la sosta (BatchedMesh): vernice + sagoma e angolo nel canale w. */
export function fleetColor(hex: string, shape: FleetShape, yaw: number) {
  const c = new THREE.Color(hex), a = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return new THREE.Vector4(c.r, c.g, c.b, shape * 8 + a);
}

/** InstancedMesh della flotta (traffico, rivali): tutte berline finché setFleetShape non sceglie. */
export function fleetMesh(count: number, lit = true) {
  const im = new THREE.InstancedMesh(fleetGeometry('instanced'), fleetMaterial('instanced', lit), count);
  for (let i = 0; i < count; i++) setFleetShape(im, i, 0);
  return im;
}
const morph = { morphTargetInfluences: [0, 0, 0] } as unknown as THREE.Mesh;
export function setFleetShape(im: THREE.InstancedMesh, i: number, shape: FleetShape) {
  morph.morphTargetInfluences!.fill(0);
  if (shape) morph.morphTargetInfluences![shape - 1] = 1;
  im.setMorphAt(i, morph);
  im.morphTexture!.needsUpdate = true;
}

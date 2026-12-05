// Dettaglio PBR delle superfici (ticket 14, 16 + roughness/bagnato TSL):
// grana di asfalto, suolo, roccia e lastre da texture CC0 di ambientCG (Asphalt033, Ground110, Rock051, PavingStones128),
// ridotte a passa-alto in scala di grigi (0,5 = invariato). Oltre al colore, pilotano roughnessNode (corsie lucidate,
// rattoppi ruvidi, pozzanghere riflettenti con `wetness > 0`) con 0 draw call e 0 texture in più.
import * as THREE from 'three/webgpu';
import {
  texture, vertexColor, color, positionWorld, normalWorld, cameraPosition, distance, dot,
  vec3, float, mix, smoothstep, max, step, mx_noise_float, vec2, uniform,
} from 'three/tsl';
import detUrl from './tex/dettaglio.jpg?url'; // R asfalto, G suolo secco, B roccia
import pavUrl from './tex/lastre.jpg?url';

type N = any; // nodi TSL
/** Bagnato globale delle superfici (0 = pomeriggio asciutto, 0.35 = tramonto umido, 1 = sera dopo la pioggia). */
export const wetness = uniform(0);

const load = (url: string) => {
  const t = new THREE.TextureLoader().load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace; // dati, non colori
  t.anisotropy = 4; // l'asfalto si guarda di taglio
  return t;
};
let det: THREE.Texture | undefined, pav: THREE.Texture | undefined;

// Ampiezze: i canali hanno lo stesso contrasto (σ ≈ 0,11), quindi grana σ ≈ 0,22 × forza; macchie ± forza.
const GRAIN = { asphalt: 0.55, ground: 0.9, rock: 1.15, wood: 1.05, paving: 0.7 };
const BLOTCH = { asphalt: 0.12, ground: 0.22, rock: 0.18, wood: 0.28 };
const k = (v: N, s: number) => v.sub(0.5).mul(2 * s); // da 0..1 a una variazione attorno a 0
// Calcare siciliano (albedo PBR sotto il sole di sky.ts) per rocce sulle scarpate e falesie di Erice (ticket 16).
const LIMESTONE = color('#7c7569');

/** Calcola colore e roughness PBR per asfalto, marciapiedi, scarpate e terreno (0 texture/draw call in più). */
export function groundSurface(base: N, paving = false, wc?: N): { colorNode: N; roughnessNode: N } {
  det ??= load(detUrl);
  const p = positionWorld.xz;
  // Sulle facce ripide (cordoli, scarpate, pareti) la proiezione dall'alto si stira in righe: lì si proietta di lato.
  const steep = float(1).sub(step(0.7, normalWorld.y));
  const q = mix(p, vec2(positionWorld.x.add(positionWorld.z), positionWorld.y), steep);
  const d = texture(det, q.div(3.1)).rgb; // grana: una ripetizione ogni ~3 m
  // Macchie larghe (rattoppi, usura, terra più scura o chiara) da rumore procedurale.
  const m = mx_noise_float(p.div(23)).add(mx_noise_float(p.div(7).add(vec2(17, 5))).mul(0.4)); // circa −1..1
  const luma = dot(base, vec3(0.2126, 0.7152, 0.0722));
  // Sul terreno (con WorldCover) non c'è asfalto: anche le pinete scure di Martogna restano vegetazione.
  const wAsph = wc ? float(0) : float(1).sub(smoothstep(0.08, 0.12, luma)); // ROAD_COLOR lineare ≈ 0,065
  // Roccia sulle scarpate e falesie: pendenza > ~30° (normalWorld.y < 0.86), rinforzata dove WorldCover dice nudo/roccia.
  const slopeRock = float(1).sub(smoothstep(0.56, 0.86, normalWorld.y));
  const wRock = (wc ? max(slopeRock, wc.y.mul(float(1).sub(smoothstep(0.78, 0.96, normalWorld.y))).mul(0.85)) : float(1).sub(smoothstep(0.65, 0.86, normalWorld.y))).mul(float(1).sub(wAsph));
  // Strati calcarei orizzontali sulle scarpate ripide (SP31 e falesie di Erice).
  const strata = mx_noise_float(vec2(positionWorld.x.add(positionWorld.z).div(11), positionWorld.y.div(2.8)));
  const rockTint = LIMESTONE.mul(float(1).add(strata.mul(0.24)));
  const cliffBlend = float(1).sub(smoothstep(0.54, 0.84, normalWorld.y)).mul(float(1).sub(wAsph)).mul(paving ? 0 : 0.78);
  const baseCol = mix(base, rockTint, cliffBlend);

  let rest: N = k(d.g, GRAIN.ground).add(m.mul(BLOTCH.ground));
  let pavR: N = float(0.86);
  if (wc) {
    const canopy = mx_noise_float(p.div(8).add(vec2(31, 13))).add(m.mul(0.5));
    const wood = k(d.g, GRAIN.wood).add(canopy.mul(BLOTCH.wood));
    rest = mix(rest, wood, wc.x);
  }
  if (paving) {
    pav ??= load(pavUrl);
    const pv = texture(pav, q.div(2)).r;
    // Le lastre misurano ~0,5 × 0,25 m nella texture: 2 m per ripetizione. Vernice e cordoli (molto chiari) restano lisci.
    rest = mix(k(pv, GRAIN.paving), k(d.r, 0.3), smoothstep(0.5, 0.65, luma));
    pavR = mix(float(0.66).add(pv.mul(0.26)), float(0.75), smoothstep(0.5, 0.65, luma));
  }
  const rockG = k(d.b, GRAIN.rock).add(strata.mul(0.22)).add(m.mul(BLOTCH.rock));
  const g = mix(mix(rest, rockG, wRock), k(d.r, GRAIN.asphalt).add(m.mul(BLOTCH.asphalt)), wAsph);
  // Lontano la grana sfuma via entro 600 m.
  const fade = float(1).sub(smoothstep(150, 600, distance(positionWorld, cameraPosition)));

  // Pozzanghere e lucentezza sull'asfalto/lastre (visibili in modo sottile anche d'asciutto, a specchio con wetness = 1).
  const flatMask = smoothstep(0.82, 0.96, normalWorld.y);
  const puddleField = mx_noise_float(p.div(14).add(vec2(3.7, 11.2))).add(mx_noise_float(p.div(4.8)).mul(0.35));
  const puddle = smoothstep(0.08, 0.42, puddleField).mul(flatMask);
  const wetAmt = wetness.mul(wAsph.add(paving ? float(0.65) : float(0)).min(1));
  const wetDarken = float(1).sub(wetAmt.mul(float(0.32).add(puddle.mul(0.24))));

  // Roughness PBR viva: asfalto tra 0.56 (lucidato dalle gomme) e 0.90 (rattoppi ruvidi); con pioggia scende a 0.06 nelle pozzanghere.
  const dryAsphR = float(0.60).add(d.r.mul(0.26)).add(m.mul(0.08)).clamp(0.52, 0.93);
  const wetAsphR = mix(float(0.24).add(d.r.mul(0.14)), float(0.06), puddle);
  const asphR = mix(dryAsphR, wetAsphR, wetness);
  const baseSurfR = paving ? mix(pavR, mix(float(0.32), float(0.10), puddle), wetness.mul(0.85)) : float(0.94).sub(wetness.mul(wRock).mul(0.22));
  const rough = mix(baseSurfR, asphR, wAsph);
  const roughnessNode = mix(float(0.92), rough, fade.max(wetness.mul(wAsph)));

  const colorNode = baseCol.mul(max(float(0.2), float(1).add(g.mul(fade)))).mul(wetDarken);
  return { colorNode, roughnessNode };
}

/** Compatibilità: solo nodo colore. */
export const groundDetail = (base: N, paving = false, wc?: N): N => groundSurface(base, paving, wc).colorNode;

/** Materiale di strade e marciapiedi: colore fisso (`hex`) o colore ai vertici (`null`), con grana e roughness PBR. */
export function detailMaterial(hex: string | null, paving = false) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  const s = groundSurface(hex ? color(hex) : vertexColor(), paving);
  m.colorNode = s.colorNode;
  m.roughnessNode = s.roughnessNode;
  return m;
}

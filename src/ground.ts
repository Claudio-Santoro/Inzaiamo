// Dettaglio delle superfici (ticket 14): grana di asfalto, suolo, roccia e lastre da texture CC0 di ambientCG
// (Asphalt033, Ground110, Rock051, PavingStones128), ridotte a passa-alto in scala di grigi (0,5 = invariato).
// Si proiettano dall'alto in metri e modulano il colore che la superficie ha già: niente UV, niente draw call in più,
// una lettura per pixel (due sui marciapiedi) più un rumore procedurale. Il canale si sceglie dal colore (scuro = asfalto) e dalla pendenza (ripido = roccia).
// ponytail: JPG e non KTX2. due 512² con mipmap stanno sotto i 2,5 MB di VRAM, e il transcoder Basis peserebbe più delle
// texture all'avvio (ticket 09). Passare a KTX2 quando le texture crescono.
import * as THREE from 'three/webgpu';
import { texture, vertexColor, color, positionWorld, normalWorld, cameraPosition, distance, dot, vec3, float, mix, smoothstep, max, step, mx_noise_float, vec2 } from 'three/tsl';
import detUrl from './tex/dettaglio.jpg?url'; // R asfalto, G suolo secco, B roccia
import pavUrl from './tex/lastre.jpg?url';

type N = any; // nodi TSL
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
const BLOTCH = { asphalt: 0.1, ground: 0.22, rock: 0.18, wood: 0.28 };
const k = (v: N, s: number) => v.sub(0.5).mul(2 * s); // da 0..1 a una variazione attorno a 0
// Calcare siciliano (albedo PBR sotto il sole di sky.ts) per rocce sulle scarpate e falesie di Erice (ticket 16).
const LIMESTONE = color('#7c7569');

/** Colore `base` (lineare) con la grana della superficie.
 *  `paving`: le parti chiare sono lastre (marciapiedi), non suolo.
 *  `wc`: pesi biomi ESA WorldCover (vec3: x=bosco/macchia, y=roccia/nudo/urbano, z=campi/erba). */
export function groundDetail(base: N, paving = false, wc?: N): N {
  det ??= load(detUrl);
  const p = positionWorld.xz;
  // Sulle facce ripide (cordoli, scarpate, pareti) la proiezione dall'alto si stira in righe: lì si proietta di lato.
  // Si cambiano le coordinate, non si legge due volte la texture.
  const steep = float(1).sub(step(0.7, normalWorld.y));
  const q = mix(p, vec2(positionWorld.x.add(positionWorld.z), positionWorld.y), steep);
  const d = texture(det, q.div(3.1)).rgb; // grana: una ripetizione ogni ~3 m
  // Macchie larghe (rattoppi, terra più scura o più chiara) da rumore procedurale: rompono la ripetizione della grana,
  // che a 3 m si riconoscerebbe. Il passa-alto della texture le ha tolte, quindi non si possono leggere da lì.
  const m = mx_noise_float(p.div(23)).add(mx_noise_float(p.div(7).add(vec2(17, 5))).mul(0.4)); // circa −1..1
  const luma = dot(base, vec3(0.2126, 0.7152, 0.0722));
  // Sul terreno (con WorldCover) non c'è asfalto: anche le pinete scure di Martogna restano vegetazione, non asfalto.
  const wAsph = wc ? float(0) : float(1).sub(smoothstep(0.08, 0.12, luma)); // ROAD_COLOR lineare ≈ 0,065
  // Roccia sulle scarpate e falesie: pendenza > ~30° (normalWorld.y < 0.86), rinforzata dove WorldCover dice nudo/roccia.
  const slopeRock = float(1).sub(smoothstep(0.56, 0.86, normalWorld.y));
  const wRock = (wc ? max(slopeRock, wc.y.mul(float(1).sub(smoothstep(0.78, 0.96, normalWorld.y))).mul(0.85)) : float(1).sub(smoothstep(0.65, 0.86, normalWorld.y))).mul(float(1).sub(wAsph));
  // Strati calcarei orizzontali sulle scarpate ripide (SP31 e falesie di Erice): trasforma le scarpate in roccia viva.
  const strata = mx_noise_float(vec2(positionWorld.x.add(positionWorld.z).div(11), positionWorld.y.div(2.8)));
  const rockTint = LIMESTONE.mul(float(1).add(strata.mul(0.24)));
  const cliffBlend = float(1).sub(smoothstep(0.54, 0.84, normalWorld.y)).mul(float(1).sub(wAsph)).mul(paving ? 0 : 0.78);
  const baseCol = mix(base, rockTint, cliffBlend);

  let rest: N = k(d.g, GRAIN.ground).add(m.mul(BLOTCH.ground));
  if (wc) {
    // Bosco e macchia (Martogna, Erice): grana organica più mossa con macchie fitte a scala di chioma (~8 m).
    const canopy = mx_noise_float(p.div(8).add(vec2(31, 13))).add(m.mul(0.5));
    const wood = k(d.g, GRAIN.wood).add(canopy.mul(BLOTCH.wood));
    rest = mix(rest, wood, wc.x);
  }
  if (paving) {
    pav ??= load(pavUrl);
    // Le lastre misurano ~0,5 × 0,25 m nella texture: 2 m per ripetizione. Vernice e cordoli (molto chiari) restano lisci.
    rest = mix(k(texture(pav, q.div(2)).r, GRAIN.paving), k(d.r, 0.3), smoothstep(0.5, 0.65, luma));
  }
  const rockG = k(d.b, GRAIN.rock).add(strata.mul(0.22)).add(m.mul(BLOTCH.rock));
  const g = mix(mix(rest, rockG, wRock), k(d.r, GRAIN.asphalt).add(m.mul(BLOTCH.asphalt)), wAsph);
  // Lontano la grana diventerebbe rumore (e le mipmap la spengono comunque): sfuma via entro 600 m.
  const fade = float(1).sub(smoothstep(150, 600, distance(positionWorld, cameraPosition)));
  return baseCol.mul(max(float(0.2), float(1).add(g.mul(fade))));
}

/** Materiale di strade e marciapiedi: colore fisso (`hex`) o colore ai vertici (`null`), con la grana. */
export function detailMaterial(hex: string | null, paving = false) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  m.colorNode = groundDetail(hex ? color(hex) : vertexColor(), paving);
  return m;
}

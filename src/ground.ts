// Dettaglio PBR delle superfici (ticket 14, 16 + roughness/bagnato TSL):
// grana di asfalto, suolo, roccia e lastre da texture CC0 di ambientCG (Asphalt033, Ground110, Rock051, PavingStones128),
// ridotte a passa-alto in scala di grigi (0,5 = invariato). Oltre al colore, pilotano roughnessNode (corsie lucidate,
// rattoppi ruvidi, pozzanghere riflettenti con `wetness > 0`) con 0 draw call e 0 texture in più.
import * as THREE from 'three/webgpu';
import {
  texture, vertexColor, color, positionWorld, normalWorld, cameraPosition, distance, dot,
  vec3, float, mix, smoothstep, max, min, step, abs, mx_noise_float, vec2, uniform, floor, fract, sin, normalize, pow, Fn, If,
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

/** Calcola colore, roughness e riflessi notturni su bagnato PBR per asfalto, marciapiedi, scarpate e terreno (0 texture/draw call in più). */
export function groundSurface(base: N, paving = false, wc?: N): { colorNode: N; roughnessNode: N; emissiveNode: N } {
  det ??= load(detUrl);
  const p = positionWorld.xz;
  const ny = abs(normalWorld.y); // strade e marciapiedi sono DoubleSide: normalWorld.y può essere -1 o +1
  // Sulle facce ripide (cordoli, scarpate, pareti) la proiezione dall'alto si stira in righe: lì si proietta di lato.
  const steep = float(1).sub(step(0.7, ny));
  const q = mix(p, vec2(positionWorld.x.add(positionWorld.z), positionWorld.y), steep);
  const d = texture(det, q.div(3.1)).rgb; // grana: una ripetizione ogni ~3 m
  // Macchie larghe (rattoppi, usura, terra più scura o chiara) da rumore procedurale.
  const m = mx_noise_float(p.div(23)).add(mx_noise_float(p.div(7).add(vec2(17, 5))).mul(0.4)); // circa −1..1
  const baseRgb = base.rgb; // vertexColor() è vec4(..., 1.0): senza .rgb, dot(base, vec3) sommerebbe +1.0 dall'alpha!
  const luma = dot(baseRgb, vec3(0.2126, 0.7152, 0.0722));
  // Sul terreno (con WorldCover) non c'è asfalto: anche le pinete scure di Martogna restano vegetazione.
  const wAsph = wc ? float(0) : float(1).sub(smoothstep(0.08, 0.12, luma)); // ROAD_COLOR lineare ≈ 0,08
  const flatMask = smoothstep(0.82, 0.96, ny);

  // Pavimentazioni storiche in pietra (Milestone 1):
  // - Basolato in pietra chiara/grigia nel centro storico di Trapani (x < -980, piano);
  // - Acciottolato/selciato ericino nel borgo medievale di Erice (x > 4600, quota > 540 m).
  const chroma = max(baseRgb.r, max(baseRgb.g, baseRgb.b)).sub(min(baseRgb.r, min(baseRgb.g, baseRgb.b)));
  const stoneColorMask = smoothstep(0.14, 0.18, luma)
    .mul(float(1).sub(smoothstep(0.36, 0.42, luma)))
    .mul(float(1).sub(smoothstep(0.05, 0.10, chroma)))
    .mul(flatMask);
  const wBasolato = (wc || paving) ? float(0) : stoneColorMask.mul(step(positionWorld.x, -980)).mul(step(positionWorld.y, 12));
  const wCobble = (wc || paving) ? float(0) : stoneColorMask.mul(step(4600, positionWorld.x)).mul(step(540, positionWorld.y));
  const wStoneRoad = max(wBasolato, wCobble);

  // Roccia sulle scarpate e falesie: pendenza > ~30° (ny < 0.86), rinforzata dove WorldCover dice nudo/roccia.
  const slopeRock = float(1).sub(smoothstep(0.56, 0.86, ny));
  const wRock = (wc ? max(slopeRock, wc.y.mul(float(1).sub(smoothstep(0.78, 0.96, ny))).mul(0.85)) : float(1).sub(smoothstep(0.65, 0.86, ny))).mul(float(1).sub(wAsph)).mul(float(1).sub(wStoneRoad));
  // Strati calcarei orizzontali sulle scarpate ripide (SP31 e falesie di Erice).
  const strata = mx_noise_float(vec2(positionWorld.x.add(positionWorld.z).div(11), positionWorld.y.div(2.8)));
  const rockTint = LIMESTONE.mul(float(1).add(strata.mul(0.24)));
  const cliffBlend = float(1).sub(smoothstep(0.54, 0.84, ny)).mul(float(1).sub(wAsph)).mul(float(1).sub(wStoneRoad)).mul(paving ? 0 : 0.78);
  const baseCol = mix(baseRgb, rockTint, cliffBlend);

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
    pavR = mix(float(0.78).add(pv.mul(0.16)), float(0.82), smoothstep(0.5, 0.65, luma)); // ticket 32: d'asciutto la pietra è opaca
    // Spartitraffico dei viali a palme (ticket 35, colore più verde che rosso): terra con ciuffi d'erba, non lastre.
    const wSoil = smoothstep(0.0, 0.02, baseRgb.g.sub(baseRgb.r));
    const tuft = mx_noise_float(p.mul(1.4)).add(mx_noise_float(p.mul(4.1)).mul(0.5));
    rest = mix(rest, k(d.g, GRAIN.ground).add(m.mul(BLOTCH.ground)).add(tuft.mul(0.3)), wSoil);
    pavR = mix(pavR, float(0.97), wSoil);
  } else if (!wc) {
    // Basolato trapanese (grandi basole calcaree ~65×35 cm) e selciato ericino (piccoli conci/ciottoli ~20 cm)
    pav ??= load(pavUrl);
    const basTex = texture(pav, p.div(2.55)).r;
    const basRow = floor(p.y.div(0.42));
    const basCell = floor(vec2(p.x.add(basRow.mul(0.31)).div(0.68), p.y.div(0.42)));
    const basRnd = fract(sin(dot(basCell, vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5);
    const basFx = fract(p.x.add(basRow.mul(0.31)).div(0.68));
    const basFy = fract(p.y.div(0.42));
    const basJoint = float(1).sub(smoothstep(0.0, 0.055, basFx).mul(smoothstep(0.0, 0.055, float(1).sub(basFx))).mul(smoothstep(0.0, 0.075, basFy)).mul(smoothstep(0.0, 0.075, float(1).sub(basFy))));
    const basGrain = k(basTex, 0.42).add(basRnd.mul(0.12)).sub(basJoint.mul(0.22)).add(m.mul(0.08));

    const cobTex = texture(pav, p.div(0.88)).r;
    const cobRow = floor(p.y.div(0.22));
    const cobCell = floor(vec2(p.x.add(cobRow.mul(0.11)).div(0.22), p.y.div(0.22)));
    const cobRnd = fract(sin(dot(cobCell, vec2(39.346, 11.135))).mul(43758.5453)).sub(0.5);
    const cobFx = fract(p.x.add(cobRow.mul(0.11)).div(0.22));
    const cobFy = fract(p.y.div(0.22));
    const cobJoint = float(1).sub(smoothstep(0.0, 0.10, cobFx).mul(smoothstep(0.0, 0.10, float(1).sub(cobFx))).mul(smoothstep(0.0, 0.10, cobFy)).mul(smoothstep(0.0, 0.10, float(1).sub(cobFy))));
    const cobGrain = k(cobTex, 0.55).add(cobRnd.mul(0.18)).sub(cobJoint.mul(0.28)).add(m.mul(0.10));

    rest = mix(rest, basGrain, wBasolato);
    rest = mix(rest, cobGrain, wCobble);
    pavR = mix(float(0.86), float(0.68).add(basTex.mul(0.16)).add(basJoint.mul(0.14)), wBasolato);
    pavR = mix(pavR, float(0.74).add(cobTex.mul(0.14)).add(cobJoint.mul(0.12)), wCobble);
  }
  const rockG = k(d.b, GRAIN.rock).add(strata.mul(0.22)).add(m.mul(BLOTCH.rock));
  // Asfalto vissuto (ticket 32, foto di Via Fardella): rattoppi più scuri a bordo netto e crepe sottili a gruppi.
  const patchN = mx_noise_float(p.div(9).add(vec2(41, 7)));
  const patch = smoothstep(0.30, 0.33, patchN);
  const crackZone = smoothstep(0.05, 0.25, mx_noise_float(p.div(17).add(vec2(-9, 23))));
  const crack = float(1).sub(smoothstep(0.0, 0.022, abs(mx_noise_float(p.div(1.9).add(vec2(5, 3)))))).mul(crackZone);
  const asphG = k(d.r, GRAIN.asphalt).add(m.mul(BLOTCH.asphalt)).sub(patch.mul(0.16)).sub(crack.mul(0.32));
  const g = mix(mix(rest, rockG, wRock), asphG, wAsph);
  // Lontano la grana sfuma via entro 600 m.
  const fade = float(1).sub(smoothstep(150, 600, distance(positionWorld, cameraPosition)));

  // Pozzanghere e lucentezza sull'asfalto/lastre/basolato (visibili in modo sottile anche d'asciutto, a specchio con wetness = 1).
  const puddleField = mx_noise_float(p.div(14).add(vec2(3.7, 11.2))).add(mx_noise_float(p.div(4.8)).mul(0.35));
  const puddle = smoothstep(-0.04, 0.28, puddleField).mul(flatMask);
  const wetAmt = wetness.mul(wAsph.add(paving ? float(0.65) : wStoneRoad.mul(0.85)).min(1));
  const wetDarken = float(1).sub(wetAmt.mul(float(0.32).add(puddle.mul(0.24))));

  // Roughness PBR viva: asfalto tra 0.56 (lucidato dalle gomme) e 0.90 (rattoppi ruvidi); basolato/ciottoli lucidi sul bagnato.
  const dryAsphR = float(0.60).add(d.r.mul(0.26)).add(m.mul(0.08)).clamp(0.52, 0.93);
  const wetAsphR = mix(float(0.24).add(d.r.mul(0.14)), float(0.06), puddle);
  const asphR = mix(dryAsphR, wetAsphR, wetness);
  const stoneWetR = mix(pavR, mix(float(0.26), float(0.08), puddle), wetness.mul(0.9));
  const baseSurfR = paving
    ? mix(pavR, mix(float(0.32), float(0.10), puddle), wetness.mul(0.85))
    : mix(float(0.94).sub(wetness.mul(wRock).mul(0.22)), stoneWetR, wStoneRoad);
  const rough = mix(baseSurfR, asphR, wAsph);
  const roughnessNode = mix(float(0.92), rough, fade.max(wetness.mul(max(wAsph, wStoneRoad))));

  const colorNode = baseCol.mul(max(float(0.2), float(1).add(g.mul(fade)))).mul(wetDarken);

  // Riflessi caldi delle vetrine, insegne e lampioni sulle pozzanghere in `Sera bagnata` (solo strade/basolato urbani).
  // nightRoad è 0 per wetness ≤ 0,35 (pomeriggio e tramonto): i 4 rumori stanno in un ramo su un uniform, che la GPU
  // salta per intero, così di giorno costano davvero zero (prima si calcolavano su ogni pixel di strada).
  let emissiveNode: N = vec3(0, 0, 0);
  if (!wc) {
    const nightRoad = smoothstep(0.35, 0.95, wetness);
    const roadMask = paving ? float(0.03).mul(flatMask) : max(wAsph, wStoneRoad);
    // Solo in ambito urbano (Trapani + Casa Santa + borgo di Erice), mai sulla SP31 buia in montagna
    const urbanZone = max(step(positionWorld.x, 2550), step(4750, positionWorld.x).mul(step(560, positionWorld.y)));
    const vDir = normalize(cameraPosition.sub(positionWorld));
    const grazing = pow(float(1).sub(abs(dot(vDir, normalWorld)).clamp(0, 1)), 1.8);
    const ripple = float(0.40).add(d.r.mul(1.15));
    const reflBase = nightRoad.mul(roadMask).mul(urbanZone).mul(float(0.03).add(puddle.mul(0.97)))
      .mul(float(0.18).add(grazing.mul(0.82))).mul(ripple).mul(fade).mul(0.18);
    emissiveNode = Fn(() => {
      const e = vec3(0, 0, 0).toVar();
      If(wetness.greaterThan(0.35), () => {
        // Scie riflesse luminose nelle pozzanghere: mx_noise_float è centrato a 0 (~±0.35), quindi soglie in [-0.18, 0.26]
        const nWarm = smoothstep(-0.16, 0.26, mx_noise_float(p.mul(0.075).add(vec2(1.7, 4.3))).mul(0.68).add(mx_noise_float(p.mul(0.24)).mul(0.32)));
        const nShop = smoothstep(-0.20, 0.24, mx_noise_float(p.mul(0.12).add(vec2(19.4, -7.2))));
        const warmPool = mix(color('#ffca78'), color('#fff0cc'), nShop);
        const coolAccent = color('#98e4ff'); // riflesso cielo/vetrine fredde
        const accentMask = smoothstep(0.14, 0.34, mx_noise_float(p.mul(0.09).add(vec2(-11.3, 27.1))));
        e.assign(mix(warmPool, coolAccent, accentMask.mul(0.45)).mul(reflBase.mul(nWarm)));
      });
      return e;
    })();
  }
  return { colorNode, roughnessNode, emissiveNode };
}

/** Compatibilità: solo nodo colore. */
export const groundDetail = (base: N, paving = false, wc?: N): N => groundSurface(base, paving, wc).colorNode;

/** Materiale di strade e marciapiedi: colore fisso (`hex`) o colore ai vertici (`null`), con grana, roughness e riflessi bagnati PBR. */
export function detailMaterial(hex: string | null, paving = false) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  const s = groundSurface(hex ? color(hex) : vertexColor(), paving);
  m.colorNode = s.colorNode;
  m.roughnessNode = s.roughnessNode;
  m.emissiveNode = s.emissiveNode;
  return m;
}

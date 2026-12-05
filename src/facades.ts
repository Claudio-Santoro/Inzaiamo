// Facciate procedurali per quartiere e tetti in coppi (TSL, ticket 17):
// - zone 0 (Via Fardella / città nuova): palazzine del dopoguerra, negozi al piano terra, balconi continui, persiane a lamelle;
// - zone 1 (Centro storico di Trapani): tufo dorato, marcapiano in pietra chiara, portoni ad arco, cornici finestre, balconcini in ferro;
// - zone 2 (Borgo medievale di Erice): conci di pietra calcarea, portoni in legno, piccole finestre con architrave, tetti a falde in coppi;
// - zone 3 (Casa Santa): palazzine residenziali mediterranee con intonaci caldi, meno negozi al piano terra, persiane.
// ExtrudeGeometry dà alle pareti uv = (coordinata orizzontale in metri, 1 - altezza dalla base in metri).
import * as THREE from 'three/webgpu';
import {
  attribute, uv, float, vec2, vec3, color, floor, fract, sin, dot, step, mix, abs,
  normalLocal, positionWorld, cameraPosition, distance, smoothstep, max, normalize, mx_noise_float, uniform,
} from 'three/tsl';
import { wetness } from './ground';

/** Intensità luci notturne nelle finestre e negozi (0 = giorno, 0.45 = tramonto, 1 = sera/notte). */
export const nightMix = uniform(0);

type N = any; // nodi TSL: i tipi di three/tsl non aiutano qui
const rnd = (v: N) => fract(sin(dot(v, vec2(12.9898, 78.233))).mul(43758.5453));
const inside = (p: N, x0: N, x1: N, y0: N, y1: N) =>
  step(x0, p.x).mul(step(p.x, x1)).mul(step(y0, p.y)).mul(step(p.y, y1));

/** Materiale degli edifici: vuole gli attributi `color` (intonaco), `bh` (altezza) e `seed` (zona + seme 0..0,99; <0 = monumento). */
export function facadeMaterial() {
  const base = attribute('color', 'vec3'), bh = attribute('bh', 'float'), seed = attribute('seed', 'float');
  const h = float(1).sub(uv().y), u = uv().x; // metri: altezza dalla base e posizione lungo la parete
  const wall = step(abs(normalLocal.y), 0.5);
  const pitched = step(0.5, normalLocal.y).mul(step(normalLocal.y, 0.9992));

  // Zona codificata nella parte intera di seed: 0 Fardella, 1 Centro storico, 2 Erice, 3 Casa Santa.
  const zone = floor(max(float(0), seed));
  const isCentro = step(0.5, zone).mul(step(zone, 1.5));
  const isBorgo = step(1.5, zone).mul(step(zone, 2.5));
  const isCasa = step(2.5, zone);
  const id = floor(fract(max(float(0), seed)).mul(97).add(0.5)); // intero stabile per edificio

  // Passo dei piani e delle campate per quartiere: centro storico più slanciato, Erice più raccolto.
  const FLOOR = mix(mix(float(3.2), float(3.45), isCentro), mix(float(3.0), float(3.1), isCasa), max(isBorgo, isCasa));
  const BAY = mix(mix(float(3.6), float(3.15), isCentro), mix(float(3.1), float(3.5), isCasa), max(isBorgo, isCasa));

  const level = floor(h.div(FLOOR)), bay = floor(u.div(BAY));
  const p = vec2(fract(u.div(BAY)).mul(BAY), fract(h.div(FLOOR)).mul(FLOOR));
  const r = rnd(vec2(bay.add(id.mul(31)), level.add(id)));
  const top = floor(bh.sub(FLOOR.mul(0.95)).div(FLOOR));
  const ground = step(level, 0.5);
  const upper = step(1, level).mul(step(level, top));

  // Grana d'intonaco e patina sulle facciate (sfuma oltre 400 m): elimina l'effetto plastica piatta.
  const distFade = float(1).sub(smoothstep(100, 420, distance(positionWorld, cameraPosition)));
  const blotch = mx_noise_float(positionWorld.mul(0.18));
  const grain = mx_noise_float(positionWorld.mul(1.7)).mul(0.5).add(blotch.mul(0.5));
  let wallCol: N = base.mul(float(1).add(grain.mul(0.09).mul(distFade)));

  // Zoccolo in pietra al piede e cornicione in alto (a Erice ombra di gronda sotto le tegole).
  const plinthH = mix(float(0.42), float(0.65), isCentro);
  const corniceH = mix(float(0.45), float(0.58), isCentro);
  const cornice = step(bh.sub(corniceH), h);
  const marcapiano = isCentro.mul(upper).mul(inside(p, float(0), BAY, float(0), float(0.16)));

  // Piano terra: negozi con saracinesche a Fardella (e ~30% a Casa Santa), portoni ad arco in centro storico,
  // portoni in legno e piccole finestre nel borgo di Erice.
  const hasShop = float(1).sub(isBorgo).mul(float(1).sub(isCentro)).mul(mix(float(1), step(68, id), isCasa));
  const shop = ground.mul(hasShop).mul(inside(p, float(0.45), BAY.sub(0.45), float(0), float(2.7)));
  const archX = p.x.sub(BAY.mul(0.5)).div(0.85);
  const archY = max(float(0), p.y.sub(2.05)).div(0.75);
  const archIn = step(archX.mul(archX).add(archY.mul(archY)), float(1)).mul(step(float(0), p.y));
  const archRim = step(archX.mul(archX).add(archY.mul(archY)), float(1.32)).mul(float(1).sub(archIn)).mul(step(float(0.1), p.y));
  const portal = ground.mul(isCentro).mul(archIn);
  const portalFrame = ground.mul(isCentro).mul(archRim);
  const woodDoor = ground.mul(isBorgo.add(isCasa.mul(float(1).sub(hasShop)))).mul(step(0.55, r))
    .mul(inside(p, BAY.mul(0.5).sub(0.52), BAY.mul(0.5).add(0.52), float(0), float(2.25)));
  const plinth = step(h, plinthH).mul(float(1).sub(shop)).mul(float(1).sub(portal)).mul(float(1).sub(woodDoor));

  // Balconi: continui del dopoguerra a Fardella (e metà Casa Santa), stretti in pietra con ferro battuto in centro storico, assenti a Erice.
  const balcProb = mix(mix(float(68), float(76), isCentro), float(48), isCasa);
  const balcBld = step(id, balcProb).mul(float(1).sub(isBorgo));
  const r2 = rnd(vec2(bay.add(id.mul(7)), level.mul(3).add(id)));
  const r2up = rnd(vec2(bay.add(id.mul(7)), level.add(1).mul(3).add(id)));
  const balcThresh = mix(float(0.33), float(0.28), isCentro);
  const balc = upper.mul(balcBld).mul(step(balcThresh, r2));
  const balcAbove = step(1, level.add(1)).mul(step(level.add(1), top)).mul(balcBld).mul(step(balcThresh, r2up));
  const bx0 = mix(float(0.42), BAY.mul(0.5).sub(0.85), isCentro);
  const bx1 = mix(BAY.sub(0.42), BAY.mul(0.5).add(0.85), isCentro);
  const slab = balc.mul(inside(p, bx0, bx1, float(0), float(0.18)));
  const rail = balc.mul(inside(p, bx0, bx1, float(0.18), float(1.12)));
  const railBar = rail.mul(step(0.64, fract(p.x.mul(7.5))).add(step(1.04, p.y)).min(1));
  const slabShade = balcAbove.mul(inside(p, bx0, bx1, FLOOR.sub(0.45), FLOOR));

  // Finestre: proporzioni per quartiere, cornici in tufo chiaro in centro storico e architravi in pietra a Erice.
  const winHalf = mix(mix(float(0.64), float(0.54), isCentro), float(0.48), isBorgo);
  const wx0 = BAY.mul(0.5).sub(winHalf), wx1 = BAY.mul(0.5).add(winHalf);
  const wy0 = mix(mix(float(0.85), float(0.95), isBorgo), float(0.18), balc);
  const wy1 = mix(mix(float(2.58), float(2.72), isCentro), float(2.25), isBorgo);
  const groundWin = ground.mul(float(1).sub(hasShop)).mul(float(1).sub(isCentro)).mul(float(1).sub(woodDoor));
  const winMask = upper.add(groundWin).min(1);
  const win = winMask.mul(inside(p, wx0, wx1, wy0, wy1));
  // Imbotte/recesso scuro attorno alle finestre: dà profondità reale alle aperture sotto la luce radente.
  const winReveal = win.mul(float(1).sub(inside(p, wx0.add(0.07), wx1.sub(0.07), wy0.add(0.06), wy1.sub(0.11))));
  const winFrame = winMask.mul(max(isCentro, isBorgo)).mul(inside(p, wx0.sub(0.12), wx1.add(0.12), wy0.sub(0.1), wy1.add(0.16))).mul(float(1).sub(win));
  const sill = upper.mul(float(1).sub(balc)).mul(inside(p, wx0.sub(0.14), wx1.add(0.14), wy0.sub(0.14), wy0));

  // Persiane alla siciliana con lamelle orizzontali: verde bottiglia, marrone scuro o grigio-azzurro in centro; legno scuro a Erice.
  const shGreen = mix(color('#486646'), color('#35523b'), isCentro);
  const shBrown = mix(color('#6b4830'), color('#4e3423'), max(isCentro, isBorgo));
  const shSlate = color('#4e616b');
  let shutter: N = mix(shGreen, shBrown, step(52, id));
  shutter = mix(shutter, shSlate, isCentro.mul(step(78, id)));
  shutter = mix(shutter, color('#4a3322'), isBorgo);
  const louver = float(0.80).add(step(0.5, fract(p.y.mul(14))).mul(0.20)); // lamelle delle persiane più scolpite
  const glass = color('#16202a');
  const winClosed = step(0.46, r);
  const winCol = mix(glass, shutter.mul(louver).mul(float(0.86).add(r.mul(0.28))), winClosed).mul(mix(float(1), float(0.55), winReveal));
  const shopClosed = step(0.55, r);
  const roll = color('#868887').mul(float(0.78).add(step(0.5, fract(p.y.mul(7))).mul(0.22)));
  const shopCol = mix(glass, roll, shopClosed);
  const portalGlass = step(0.6, r);
  const portalCol = mix(color('#3d2a1c'), glass, portalGlass); // portone in legno o vetrina scura

  const tufoLight = color('#dfd2b6');
  wallCol = mix(wallCol, base.mul(0.72), plinth);
  wallCol = mix(wallCol, mix(base.mul(1.12), tufoLight, isCentro.mul(0.65)), cornice.mul(float(1).sub(isBorgo)));
  wallCol = mix(wallCol, base.mul(0.68), cornice.mul(isBorgo)); // ombra di gronda sotto le tegole di Erice
  wallCol = mix(wallCol, tufoLight.mul(0.96), marcapiano);
  wallCol = mix(wallCol, tufoLight.mul(0.95), portalFrame);
  wallCol = mix(wallCol, mix(tufoLight, color('#b8ad99'), isBorgo), winFrame.mul(0.75));
  wallCol = mix(wallCol, vec3(0.86, 0.83, 0.77), sill);
  wallCol = mix(wallCol, winCol, win);
  wallCol = mix(wallCol, portalCol, portal);
  wallCol = mix(wallCol, color('#422d1e'), woodDoor);
  wallCol = mix(wallCol, wallCol.mul(0.6), slabShade);
  wallCol = mix(wallCol, mix(vec3(0.14, 0.14, 0.15), vec3(0.09, 0.09, 0.1), isCentro), railBar);
  wallCol = mix(wallCol, mix(vec3(0.8, 0.78, 0.74), tufoLight.mul(0.9), isCentro), slab);
  wallCol = mix(wallCol, shopCol, shop);

  // Conci di pietra calcarea irregolari a Erice: corsi da 42 cm, giunti sfalsati, variazione tonale per concio.
  const course = floor(h.div(0.42)), shift = course.mul(0.53), len = float(0.55).add(rnd(vec2(course, id)).mul(0.55));
  const block = floor(u.add(shift).div(len));
  const joint = step(0.93, fract(h.div(0.42))).add(step(0.95, fract(u.add(shift).div(len)))).min(1);
  const stone = isBorgo.mul(float(1).sub(win)).mul(float(1).sub(woodDoor));
  wallCol = mix(wallCol, wallCol.mul(float(0.86).add(rnd(vec2(block, course.add(id))).mul(0.24))), stone);
  wallCol = mix(wallCol, wallCol.mul(0.76), stone.mul(joint));

  // Tetti: terrazze piane in città (con leggera grana e tono più caldo in centro storico) e coppi siciliani sulle falde di Erice.
  const roofNoise = mx_noise_float(positionWorld.xz.mul(0.25)).mul(0.08);
  const flatRoofCol = mix(mix(base.mul(0.78), color('#9d9586'), 0.55), color('#9f8c73'), isCentro.mul(0.45)).mul(float(1).add(roofNoise));

  // Coppi in terracotta sulle facce inclinate (normale inclinata = falda del tetto): canali lungo la pendenza e corsi sovrapposti.
  const slopeDir = normalize(vec2(normalLocal.x, normalLocal.z).add(vec2(1e-4, 0)));
  const slopePerp = vec2(slopeDir.y.negate(), slopeDir.x);
  const uTile = dot(positionWorld.xz, slopePerp); // attraverso i coppi (~24 cm)
  const vTile = dot(positionWorld.xz, slopeDir);  // lungo la falda (~38 cm)
  const tileRnd = rnd(vec2(floor(uTile.div(0.24)), floor(vTile.div(0.38))).add(id));
  const ridgeWave = sin(uTile.mul(26.18)).mul(0.5).add(0.5); // ondulazione dei coppi
  const lapShade = smoothstep(0.0, 0.22, fract(vTile.div(0.38))); // ombra del gradino tra corsi
  const clayA = color('#9f5839'), clayB = color('#b97b4f'), clayC = color('#7d462e');
  let tileCol: N = mix(clayA, clayB, tileRnd);
  tileCol = mix(tileCol, clayC, step(0.72, rnd(vec2(floor(uTile.div(0.24)).add(13), floor(vTile.div(0.38))))));
  // Variazione leggera per tetto + macchie di muschio/sole
  tileCol = tileCol.mul(float(0.88).add(fract(id.mul(0.17)).mul(0.24)));
  tileCol = tileCol.mul(mix(float(1), float(0.84).add(ridgeWave.mul(0.22)).mul(float(0.82).add(lapShade.mul(0.18))), distFade));
  const roofCol = mix(flatRoofCol, tileCol, pitched);

  // seed < 0: monumento in pietra, niente finestre né negozi (Torre di Ligny)
  const isMon = step(seed, -0.5);
  wallCol = mix(wallCol, base, isMon);
  // Occlusione cotta (ticket 15): il piede del muro, dove arriva meno cielo e rimbalza l'asfalto, è più scuro.
  wallCol = wallCol.mul(mix(float(0.6), float(1), smoothstep(0, 1.6, h))).mul(mix(float(0.86), float(1), smoothstep(0, 12, h)));
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  m.colorNode = mix(roofCol, wallCol, wall);

  // Roughness & metalness PBR differenziate: vetri lucidi, persiane satinate, saracinesche/ringhiere metalliche, intonaco opaco.
  const isGlass = wall.mul(float(1).sub(isMon)).mul(win.mul(float(1).sub(winClosed)).add(shop.mul(float(1).sub(shopClosed))).add(portal.mul(portalGlass))).min(1);
  const isShutter = wall.mul(float(1).sub(isMon)).mul(win.mul(winClosed));
  const isMetal = wall.mul(float(1).sub(isMon)).mul(shop.mul(shopClosed).mul(0.55).add(railBar.mul(0.75))).min(0.8);
  const wallRough = float(0.90).add(grain.mul(0.06)).clamp(0.80, 0.96);
  const tileRough = mix(float(0.84), float(0.38), wetness.mul(0.75)).sub(ridgeWave.mul(0.08));
  let surfR: N = mix(mix(float(0.92).sub(wetness.mul(0.35)), tileRough, pitched), wallRough, wall);
  surfR = mix(surfR, float(0.56), isShutter);
  surfR = mix(surfR, float(0.42), wall.mul(shop.mul(shopClosed).add(railBar).min(1)));
  surfR = mix(surfR, float(0.14), isGlass);
  m.roughnessNode = surfR;
  m.metalnessNode = isMetal;

  // Finestre e vetrine illuminate di sera/tramonto (pilotate da nightMix, costo ~0 di giorno).
  const rLit = rnd(vec2(bay.add(id.mul(19)), level.mul(7).add(id.mul(3))));
  const winLit = isGlass.mul(step(0.54, rLit));
  const warmLamp = mix(color('#ffae52'), color('#ffe0a6'), fract(rLit.mul(13)));
  const coolTv = color('#9ec5ff');
  const lampCol = mix(warmLamp, coolTv, step(0.90, rLit));
  const roomGrad = float(0.72).add(smoothstep(0.2, 2.4, p.y).mul(0.45));
  m.emissiveNode = lampCol.mul(winLit).mul(roomGrad).mul(nightMix).mul(1.6);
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

// Cielo, sole e atmosfera siciliana (ticket 15 + 3 modalità: pomeriggio, tramonto sulle Egadi, vera sera notturna bagnata):
// - Pomeriggio e Tramonto usano SkyMesh fisico;
// - Sera bagnata usa una cupola notturna TSL dedicata (blu notte profondo, luna, stelle discrete e nuvole velate,
//   zero sfumature arancio/tramonto), filtrata in PMREM per riflessi blu notte coerenti su auto, mare e pozzanghere;
// - Una sola foschia condivisa (hazeColor uniform) tra città, mare, Egadi e monte Erice.
import * as THREE from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import {
  uniform, positionLocal, normalize, smoothstep, mix, color, float, dot, vec3, vec4, fract, sin, floor, mx_noise_float, max, Fn, modelViewProjection,
  positionWorld, cameraPosition,
} from 'three/tsl';
import { wetness } from './ground';
import { nightMix } from './facades';

export type MoodId = 'day' | 'sunset' | 'night';
export const MOODS: MoodId[] = ['day', 'sunset', 'night'];
export const HAZE = '#c3cfd4';
/** Uniform condiviso con terrain.ts, backdrop.ts e city.ts così tutta l'atmosfera segue subito il cielo scelto. */
export const hazeColor = uniform(new THREE.Color(HAZE));
/** Direzione verso il sole (o la luna di sera) e sua luce (colore × intensità): controluce delle chiome (vegetation.ts). */
export const sunDirection = uniform(new THREE.Vector3(0, 1, 0));
export const sunLight = uniform(new THREE.Color(1, 1, 1));

type Preset = {
  elev: number; azim: number; turb: number; ray: number; mie: number; mieG: number; clouds: number;
  sunCol: string; sunInt: number; envInt: number; refl: number; haze: string; fogNear: number; fogFar: number;
  wet: number; night: number; hemiSky: string; hemiGnd: string; hemiInt: number;
  /** Tinta del cielo visto (ticket 36): [verso l'orizzonte, in alto, quanto]. Moltiplica il colore fisico di SkyMesh. */
  tint?: [string, string, number, string?];
  /** Cielo da cui nasce la luce d'ambiente, se diverso da quello che si vede: [altezza del sole, turb, ray, mie, mieG]. */
  envSky?: [number, number, number, number, number];
};

const PRESETS: Record<MoodId, Preset> = {
  // Tardo pomeriggio di Trapani (ticket 15): sole a 26° verso le Egadi, luce calda e ombre lunghe.
  day: {
    // Ticket 32: più contrasto sole/ombra e orizzonte velato come nelle foto. La luce d'ambiente viene meno dal cielo
    // (azzurrava pietra e muri in ombra) e più dal rimbalzo caldo di strade e facciate al sole (emisfero: suolo ocra).
    elev: 26, azim: -66, turb: 7.0, ray: 1.15, mie: 0.009, mieG: 0.86, clouds: 0.25,
    sunCol: '#ffd6a6', sunInt: 3.15, envInt: 0.16, refl: 0.42, haze: HAZE, fogNear: 300, fogFar: 1800,
    wet: 0, night: 0, hemiSky: '#cbd9e6', hemiGnd: '#b09a76', hemiInt: 0.62,
  },
  // Tramonto sulle Egadi: sole bassissimo, cielo ambra-viola, prime finestre accese, leggero velo umido costiero.
  // Ticket 35 (video dell'utente su Fardella e Mattarella alle 17:11 di dicembre): la luce del sole radente è poca e
  // rosata, le strade restano grigio scuro e l'ombra è lavanda; prima il cielo ambra (envInt 0,5) tingeva tutto d'arancio.
  // La luce d'ambiente viene dal cielo col sole a 19° (`envSky`): con quello del tramonto l'asfalto restava bruno anche
  // opaco e asciutto; più alto vira al ciano, più basso al giallo. Asciutto: nel video la strada non luccica.
  // Ticket 36: sole a 3,5° con disco rosso-arancio, cielo tinto (`tint`) rosso all'orizzonte e viola in alto, luce
  // diretta rosso-arancio e meno emisfero: scena più scura di prima (Mattarella 41 → 37) e asfalto ancora grigio.
  // Ticket 46 (ciclo del giorno) parte da qui.
  sunset: {
    elev: 3.5, azim: -76, turb: 12, ray: 3.0, mie: 0.012, mieG: 0.96, clouds: 0.35,
    sunCol: '#ff6a3a', sunInt: 0.3, envInt: 0.02, refl: 0.35, haze: '#b9a0a6', fogNear: 260, fogFar: 1700,
    wet: 0, night: 0.48, hemiSky: '#aa96cc', hemiGnd: '#4f4a52', hemiInt: 0.95,
    envSky: [19, 9.0, 2.8, 0.018, 0.88], tint: ['#ff5a3c', '#c08ad0', 1, '#ff9a40'],
  },
  // Vera sera notturna dopo la pioggia: cielo blu notte profondo con luna e stelle (zero toni tramonto), pozzanghere a specchio.
  night: {
    elev: 28, azim: -52, turb: 2.0, ray: 2.0, mie: 0.004, mieG: 0.8, clouds: 0.3,
    sunCol: '#88aee8', sunInt: 0.95, envInt: 1.05, refl: 1.05, haze: '#16253d', fogNear: 190, fogFar: 1400,
    wet: 1.0, night: 1.0, hemiSky: '#2e4a78', hemiGnd: '#1e1d22', hemiInt: 0.50,
  },
};

type Shiny = THREE.Material & { envMap: THREE.Texture | null; envMapIntensity: number };
const shiny = new Set<Shiny>();
let envTex: THREE.Texture | null = null, reflInt = 0.42;
/** Ticket 32: di giorno la città prende poca luce dal cielo (`envInt`, azzurrava pietra e muri in ombra), ma carrozzerie e
 *  vetri lo riflettono come prima: hanno la stessa mappa d'ambiente come `envMap` propria, con intensità `refl`. */
export function reflectSky(root: THREE.Object3D | THREE.Material) {
  const add = (m: THREE.Material) => {
    if (!('envMapIntensity' in m)) return;
    const s = m as Shiny;
    shiny.add(s); s.envMap = envTex; s.envMapIntensity = reflInt; s.needsUpdate = true;
  };
  if (root instanceof THREE.Material) return add(root);
  root.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) add(x); });
}
const seaMats = new Set<Shiny>();
let seaTex: THREE.Texture | null = null;
/** Ticket 36: il mare riflette il cielo che si vede (rosso al tramonto) quando la luce d'ambiente nasce da un altro cielo
 *  (`envSky`); negli altri casi resta com'era (luce d'ambiente della scena). */
export function reflectSkyOnSea(m: THREE.Material) {
  const s = m as Shiny;
  seaMats.add(s); s.envMap = seaTex; s.envMapIntensity = reflInt * 0.6;
}

/** Cupola notturna TSL pura (blu notte profondo + luna + stelle + nuvole velate, mai tonalità arancio da tramonto). */
function createNightDome() {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthTest: false, depthWrite: false });
  const dir = normalize(positionLocal);
  const y = max(float(0), dir.y);
  // Gradiente verticale puro blu notte: indaco scuro all'orizzonte → blu mezzanotte allo zenit.
  const horizCol = color('#192c49');
  const midCol = color('#0c1a33');
  const zenithCol = color('#050b18');
  let skyCol: any = mix(horizCol, midCol, smoothstep(0.0, 0.26, y));
  skyCol = mix(skyCol, zenithCol, smoothstep(0.22, 0.78, y));

  // Velature nuvolose notturne leggere (blu-ardesia, illuminate leggermente dalla luna)
  const cloudUV = dir.xz.div(y.add(0.28)).mul(1.8);
  const cl = smoothstep(0.15, 0.72, mx_noise_float(vec3(cloudUV.x, cloudUV.y, 1.3)).mul(0.65).add(mx_noise_float(vec3(cloudUV.x.mul(2.4), cloudUV.y.mul(2.4), 3.7)).mul(0.35)));
  skyCol = mix(skyCol, color('#253b5e'), cl.mul(0.28).mul(smoothstep(0.02, 0.25, y)));

  // Luna piena alta verso ovest-nord-ovest + alone argenteo soffuso
  const moonDir = normalize(vec3(-0.62, 0.44, -0.65));
  const mDot = max(float(0), dot(dir, moonDir));
  const moonHalo = mDot.pow(24).mul(0.28).add(mDot.pow(180).mul(0.45));
  const moonDisc = smoothstep(0.99935, 0.99965, mDot);
  skyCol = skyCol.add(color('#9fc2f5').mul(moonHalo)).add(color('#eef4ff').mul(moonDisc).mul(1.4));

  // Stelle discrete nella volta scura (sopra y > 0.12, attenuate dalle nuvole)
  const cell = floor(dir.mul(210));
  const h = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
  const star = smoothstep(0.9945, 0.9995, h).mul(smoothstep(0.10, 0.35, y)).mul(float(1).sub(cl.mul(0.75)));
  skyCol = skyCol.add(color('#dceaff').mul(star).mul(0.95));

  mat.vertexNode = Fn(() => {
    const p = (modelViewProjection as any).toVar();
    p.z.assign(p.w.mul(0.9999));
    return p;
  })();
  mat.colorNode = skyCol;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 24, 16), mat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  dome.visible = false;
  return dome;
}

export function setupSky(renderer: THREE.WebGPURenderer, scene: THREE.Scene) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  const sky = new SkyMesh();
  // Fix bug WebGPU mobile (ticket 24): SkyMesh imposta `position.z = position.w` (z_ndc = 1.0 esatto) con depthTest = true.
  // Su GPU Vulkan/WebGPU (NDC Z in [0, 1]), errori di 1 ULP lungo le facce del cubo portano z > w e clippano/scartano
  // interi triangoli o tile del cielo lasciando il nero di fondo. Soluzione: z = w * 0.9999, depthTest = false,
  // frustumCulled = false e scala 1800 (vertici a 1559 m < camera.far 2500).
  const skyMat = sky.material as THREE.NodeMaterial;
  const origVert = skyMat.vertexNode;
  if (origVert) {
    skyMat.vertexNode = Fn(() => {
      const p = (origVert as any).toVar();
      p.z.assign(p.w.mul(0.9999));
      return p;
    })();
  }
  skyMat.depthTest = false;
  skyMat.depthWrite = false;
  // Tinta verticale del tramonto (ticket 36): SkyMesh non arriva al rosso in basso e al viola in alto; spenta (0) di giorno
  // e mentre si genera la luce d'ambiente, così l'asfalto non si arrossa.
  const tintAmt = uniform(0), tintLow = uniform(new THREE.Color(1, 1, 1)), tintHigh = uniform(new THREE.Color(1, 1, 1));
  // Il disco di SkyMesh è così luminoso che la mappatura tonale lo fa sempre bianco: al tramonto ci si disegna sopra un
  // disco rosso-arancio (raggio ~1°, il sole basso sembra più grande) col bordo sfumato.
  const origColor = skyMat.colorNode!, discCol = uniform(new THREE.Color(1, 1, 1));
  skyMat.colorNode = Fn(() => {
    const dir = normalize(positionWorld.sub(cameraPosition));
    const tint = mix(tintLow as any, tintHigh as any, smoothstep(0.0, 0.6, dir.y));
    const raw = (origColor as any).rgb.mul(mix(vec3(1, 1, 1), tint, tintAmt));
    // alone del sole compresso tenendo la tinta (sopra 1,4 diventava bianco): resta rosso-arancio
    const peak = max(raw.r, max(raw.g, raw.b)), col = mix(raw, raw.mul(float(1.4).div(max(peak, 1.4))), tintAmt);
    const disc = smoothstep(0.99968, 0.99976, dot(dir, sunDirection)).mul(tintAmt);
    return vec4(mix(col, discCol as any, disc) as any, 1.0);
  })();
  sky.scale.setScalar(1800);
  sky.frustumCulled = false;
  sky.renderOrder = -10; // prima dei fondali (backdrop.ts), che non scrivono profondità
  const nightDome = createNightDome();

  const sunDir = new THREE.Vector3();
  const fog = new THREE.Fog(HAZE, 300, 1800);
  scene.fog = fog;

  const sun = new THREE.DirectionalLight('#ffd9ad', 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
  const hemi = new THREE.HemisphereLight('#bcd8f0', '#8a7e68', 0.12);
  sky.name = 'cielo'; nightDome.name = 'cielo-notte';
  scene.add(sky, nightDome, sun, sun.target, hemi);

  let envRT: THREE.RenderTarget | null = null, reflRT: THREE.RenderTarget | null = null;
  let currentMood: MoodId = 'day';
  const lastPos = new THREE.Vector3();

  function setMood(id: MoodId) {
    currentMood = id;
    const p = PRESETS[id];
    const isNight = id === 'night';
    sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - p.elev), THREE.MathUtils.degToRad(p.azim));
    sunDirection.value.copy(sunDir).normalize(); // prima delle mappe d'ambiente: il disco del tramonto lo usa
    sky.visible = !isNight;
    nightDome.visible = isNight;

    if (!isNight) {
      sky.turbidity.value = p.turb;
      sky.rayleigh.value = p.ray;
      sky.mieCoefficient.value = p.mie;
      sky.mieDirectionalG.value = p.mieG;
      sky.cloudCoverage.value = p.clouds;
      sky.sunPosition.value.copy(sunDir);
    }

    // Rigenera la mappa d'ambiente PMREM dal cielo attivo (SkyMesh di giorno/tramonto, cupola notturna blu di notte).
    const activeSky: THREE.Object3D = isNight ? nightDome : sky;
    const envScene = new THREE.Scene();
    const prevParent = activeSky.parent;
    const prevPos = activeSky.position.clone();
    activeSky.position.set(0, 0, 0);
    envScene.add(activeSky);
    const pmrem = new THREE.PMREMGenerator(renderer);
    // `envSky`: la luce d'ambiente nasce da un altro cielo (al tramonto sole a 19° e aria del vecchio tramonto: la cupola
    // rossa faceva l'asfalto bruno-arancio, ticket 35 e 36). Poi il cielo che si vede torna com'è.
    const sk = !isNight && p.envSky;
    tintAmt.value = 0;
    if (sk) {
      sky.sunPosition.value.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - sk[0]), THREE.MathUtils.degToRad(p.azim));
      [sky.turbidity.value, sky.rayleigh.value, sky.mieCoefficient.value, sky.mieDirectionalG.value] = sk.slice(1);
    }
    const nextRT = pmrem.fromScene(envScene, 0.02);
    if (sk) {
      sky.sunPosition.value.copy(sunDir);
      [sky.turbidity.value, sky.rayleigh.value, sky.mieCoefficient.value, sky.mieDirectionalG.value] = [p.turb, p.ray, p.mie, p.mieG];
    }
    if (p.tint) { tintLow.value.set(p.tint[0]); tintHigh.value.set(p.tint[1]); tintAmt.value = p.tint[2]; discCol.value.set(p.tint[3] ?? '#ffffff').multiplyScalar(1.4); }
    // con `envSky` i riflessi (auto, vetri, mare) vengono dal cielo che si vede, in una seconda mappa
    const nextRefl = sk ? pmrem.fromScene(envScene, 0.02) : null;
    if (envRT) envRT.dispose();
    if (reflRT) reflRT.dispose();
    envRT = nextRT; reflRT = nextRefl;
    scene.environment = nextRT.texture;
    scene.environmentIntensity = p.envInt;
    envTex = (nextRefl ?? nextRT).texture; reflInt = p.refl; seaTex = nextRefl?.texture ?? null;
    for (const m of shiny) { m.envMap = envTex; m.envMapIntensity = reflInt; m.needsUpdate = true; }
    for (const m of seaMats) { m.envMap = seaTex; m.envMapIntensity = reflInt * 0.6; m.needsUpdate = true; } // senza: lastra rossa
    pmrem.dispose();
    activeSky.position.copy(prevPos);
    if (prevParent) prevParent.add(activeSky); else scene.add(activeSky);

    sun.color.set(p.sunCol);
    sun.intensity = p.sunInt;
    sunLight.value.set(p.sunCol).multiplyScalar(p.sunInt);
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGnd);
    hemi.intensity = p.hemiInt;
    fog.color.set(p.haze);
    fog.near = p.fogNear;
    fog.far = p.fogFar;
    hazeColor.value.set(p.haze);
    wetness.value = p.wet;
    nightMix.value = p.night;

    follow(lastPos);
  }

  function follow(p: THREE.Vector3) {
    lastPos.copy(p);
    sky.position.copy(p);
    nightDome.position.copy(p);
    const lx = sunDir.x, ly = Math.max(0.38, sunDir.y), lz = sunDir.z, l = Math.hypot(lx, ly, lz) || 1;
    sun.position.set(p.x + (lx / l) * 150, p.y + (ly / l) * 150, p.z + (lz / l) * 150);
    sun.target.position.copy(p);
  }

  setMood('day');
  return {
    sun,
    follow,
    setMood,
    mood: () => currentMood,
    night: () => PRESETS[currentMood].night,
    wet: () => PRESETS[currentMood].wet,
    /** Regola dimensione e raggio della mappa d'ombra in base al preset grafico (graphics.ts). */
    setShadow(size: number, range: number) {
      if (sun.shadow.mapSize.x !== size) {
        sun.shadow.mapSize.set(size, size);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      Object.assign(sun.shadow.camera, { left: -range, right: range, top: range, bottom: -range });
      sun.shadow.camera.updateProjectionMatrix();
    },
  };
}

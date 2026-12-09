// Cielo, sole e atmosfera siciliana (ticket 15 + 3 modalità: pomeriggio, tramonto sulle Egadi, vera sera notturna bagnata):
// - Pomeriggio e Tramonto usano SkyMesh fisico;
// - Sera bagnata usa una cupola notturna TSL dedicata (blu notte profondo, luna, stelle discrete e nuvole velate,
//   zero sfumature arancio/tramonto), filtrata in PMREM per riflessi blu notte coerenti su auto, mare e pozzanghere;
// - Una sola foschia condivisa (hazeColor uniform) tra città, mare, Egadi e monte Erice.
import * as THREE from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import {
  uniform, positionLocal, normalize, smoothstep, mix, color, float, dot, vec3, fract, sin, floor, mx_noise_float, max, Fn, modelViewProjection,
} from 'three/tsl';
import { wetness } from './ground';
import { nightMix } from './facades';

export type MoodId = 'morning' | 'day' | 'sunset' | 'night';
/** In ordine di ciclo (ticket 46): mattina → pomeriggio → tramonto → sera → mattina. */
export const MOODS: MoodId[] = ['morning', 'day', 'sunset', 'night'];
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
  /** Cielo da cui nasce la luce d'ambiente, se diverso da quello che si vede: [altezza del sole, turb, ray, mie, mieG]. */
  envSky?: [number, number, number, number, number];
};

const PRESETS: Record<MoodId, Preset> = {
  // Mattina (ticket 46): sole basso da est sopra il monte, aria limpida e luce bianca un po' fredda, ombre lunghe verso il mare.
  morning: {
    elev: 14, azim: 104, turb: 3.6, ray: 1.5, mie: 0.006, mieG: 0.84, clouds: 0.2,
    sunCol: '#fff0dc', sunInt: 2.7, envInt: 0.18, refl: 0.42, haze: '#cad8e2', fogNear: 330, fogFar: 1900,
    wet: 0, night: 0, hemiSky: '#c6dbf0', hemiGnd: '#9d927f', hemiInt: 0.68,
  },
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
  // Ticket 36: sole a 1,5° sulle Egadi, stessa aria di prima. Il cielo va dall'azzurro-verde in alto al giallo e
  // all'arancio-rosso sull'orizzonte (lo screenshot dell'utente che gli piaceva). Il mare lo riflette (seconda mappa).
  // Scartate la tinta rossa-viola e la luce più bassa: troppo scuro per l'utente. Ticket 46 (ciclo del giorno) parte da qui.
  sunset: {
    elev: 1.5, azim: -76, turb: 9.0, ray: 2.8, mie: 0.018, mieG: 0.88, clouds: 0.35,
    sunCol: '#ff8a5a', sunInt: 0.3, envInt: 0.02, refl: 0.50, haze: '#b9a0a6', fogNear: 260, fogFar: 1700,
    wet: 0, night: 0.48, hemiSky: '#aa96cc', hemiGnd: '#4f4a52', hemiInt: 1.1,
    envSky: [19, 9.0, 2.8, 0.018, 0.88],
  },
  // Vera sera notturna dopo la pioggia: cielo blu notte profondo con luna e stelle (zero toni tramonto), pozzanghere a specchio.
  night: {
    elev: 28, azim: -52, turb: 2.0, ray: 2.0, mie: 0.004, mieG: 0.8, clouds: 0.3,
    sunCol: '#88aee8', sunInt: 0.95, envInt: 1.05, refl: 1.05, haze: '#16253d', fogNear: 190, fogFar: 1400,
    wet: 1.0, night: 1.0, hemiSky: '#2e4a78', hemiGnd: '#1e1d22', hemiInt: 0.50,
  },
};

const ca = new THREE.Color(), cb = new THREE.Color();
const mixHex = (a: string, b: string, w: number) => '#' + ca.set(a).lerp(cb.set(b), w).getHexString();
/** Preset a metà fra due momenti (ticket 46): numeri e colori interpolati; il cielo della luce d'ambiente anche. */
function blend(a: Preset, b: Preset, w: number): Preset {
  if (w <= 0) return a;
  if (w >= 1) return b;
  const o = { ...a } as Record<string, unknown>;
  for (const k of Object.keys(a) as (keyof Preset)[]) {
    const x = a[k], y = b[k];
    if (typeof x === 'number' && typeof y === 'number') o[k] = x + (y - x) * w;
    else if (typeof x === 'string' && typeof y === 'string') o[k] = mixHex(x, y, w);
  }
  const ea = a.envSky ?? [a.elev, a.turb, a.ray, a.mie, a.mieG], eb = b.envSky ?? [b.elev, b.turb, b.ray, b.mie, b.mieG];
  if (a.envSky || b.envSky) o.envSky = ea.map((v, i) => v + (eb[i] - v) * w);
  return o as Preset;
}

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
  sky.scale.setScalar(1800);
  sky.frustumCulled = false;
  sky.renderOrder = -10; // prima dei fondali (backdrop.ts), che non scrivono profondità
  const nightDome = createNightDome();

  const sunDir = new THREE.Vector3(), skySun = new THREE.Vector3(); // luce; sole del cielo fisico (verso la sera, sotto l'orizzonte)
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
  let currentMood: MoodId = 'day', cur: Preset = PRESETS.day, envAt = -1, pmrem: THREE.PMREMGenerator | null = null;
  const lastPos = new THREE.Vector3();

  /** Momento fisso dal menu (o dalla misura): cielo, luce e ambiente del preset. */
  function setMood(id: MoodId) {
    currentMood = id; envAt = -1;
    apply(PRESETS[id], id === 'night' ? 1 : 0, true);
  }

  /** Ciclo del giorno (ticket 46): t in [0, 4) sui MOODS; ogni momento resta fermo per il 60% del suo tratto, poi sfuma
   *  nel successivo. Luce, foschia, emisfero e cielo seguono ogni frame; l'ambiente PMREM (costoso) si rifà solo a
   *  gradini di 1/8 della sfumatura, cioè ogni ~12 s di gioco con 4 minuti per momento. */
  function setTime(t: number) {
    const i = Math.floor(((t % 4) + 4) % 4), f = t - Math.floor(t), w = THREE.MathUtils.smoothstep(f, 0.6, 1);
    const a = PRESETS[MOODS[i]], b = PRESETS[MOODS[(i + 1) % 4]];
    currentMood = MOODS[w < 0.5 ? i : (i + 1) % 4];
    const key = i * 8 + Math.round(w * 8);
    const regen = key !== envAt;
    if (regen) envAt = key;
    const toNight = MOODS[(i + 1) % 4] === 'night', fromNight = MOODS[i] === 'night';
    // verso e dalla sera il cielo fisico resta quello del giorno col sole che scende sotto l'orizzonte (non sale alla
    // luna della sera, che ha elev 28)
    apply(blend(a, b, w), fromNight ? 1 - w : toNight ? w : 0, regen, fromNight ? b : toNight ? a : undefined);
  }

  /** nightW: quanto è sera (0..1). Oltre 0,7 si vede la cupola notturna al posto del cielo fisico, che intanto si è
   *  scurito col sole sotto l'orizzonte (`day`: il momento di giorno da cui prende aria e azimut). Niente cupola
   *  trasparente: senza test di profondità finiva sopra tutta la scena. */
  function apply(p: Preset, nightW: number, regen: boolean, day?: Preset) {
    cur = p;
    const isNight = nightW >= 0.7;
    sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - p.elev), THREE.MathUtils.degToRad(p.azim));
    sunDirection.value.copy(sunDir).normalize();
    sky.visible = !isNight;
    nightDome.visible = isNight;

    if (!isNight) {
      const sp = day ?? p, e = sp.elev + (-3 - sp.elev) * Math.min(1, nightW / 0.7);
      sky.turbidity.value = sp.turb;
      sky.rayleigh.value = sp.ray;
      sky.mieCoefficient.value = sp.mie;
      sky.mieDirectionalG.value = sp.mieG;
      sky.cloudCoverage.value = sp.clouds;
      skySun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - e), THREE.MathUtils.degToRad(sp.azim));
      sky.sunPosition.value.copy(skySun);
    }

    if (regen) {
      // verso la sera anche il cielo della luce d'ambiente ha il sole che scende (senza: ambiente da giorno pieno)
      const s = Math.min(1, nightW / 0.7), de = day?.envSky;
      regenEnv(day ?? p, isNight, de ? [de[0] + (-3 - de[0]) * s, de[1], de[2], de[3], de[4]] : day ? undefined : p.envSky);
    }
    scene.environmentIntensity = p.envInt;
    reflInt = p.refl;
    for (const m of shiny) m.envMapIntensity = reflInt;
    for (const m of seaMats) m.envMapIntensity = reflInt * 0.6;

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

  // Rigenera la mappa d'ambiente PMREM dal cielo attivo (SkyMesh di giorno/tramonto, cupola notturna blu di notte; nel
  // ciclo tutti e due, la cupola con la sua trasparenza).
  function regenEnv(p: Preset, isNight: boolean, envSky: number[] | undefined) {
    const envScene = new THREE.Scene();
    const skies: THREE.Object3D[] = [isNight ? nightDome : sky];
    const back = skies.map((o) => [o, o.parent, o.position.clone()] as const);
    for (const o of skies) { o.position.set(0, 0, 0); envScene.add(o); }
    pmrem ??= new THREE.PMREMGenerator(renderer); // uno solo, vivo: crearlo ricompila i suoi programmi
    // `envSky`: la luce d'ambiente nasce da un altro cielo (al tramonto sole a 19° e aria del vecchio tramonto: la cupola
    // rossa faceva l'asfalto bruno-arancio, ticket 35 e 36). Poi il cielo che si vede torna com'è.
    const sk = !isNight && envSky;
    if (sk) {
      sky.sunPosition.value.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - sk[0]), THREE.MathUtils.degToRad(p.azim));
      [sky.turbidity.value, sky.rayleigh.value, sky.mieCoefficient.value, sky.mieDirectionalG.value] = sk.slice(1);
    }
    // nel ciclo si riscrive nello stesso render target: stessa texture, niente ricompilazione dei materiali
    const nextRT = pmrem.fromScene(envScene, 0.02, 0.1, 100, { renderTarget: envRT as any }) // i tipi dicono CubeRenderTarget, il codice vuole il target PMREM;
    if (sk) {
      sky.sunPosition.value.copy(skySun);
      [sky.turbidity.value, sky.rayleigh.value, sky.mieCoefficient.value, sky.mieDirectionalG.value] = [p.turb, p.ray, p.mie, p.mieG];
    }
    // con `envSky` i riflessi (auto, vetri, mare) vengono dal cielo che si vede, in una seconda mappa
    const nextRefl = sk ? pmrem.fromScene(envScene, 0.02, 0.1, 100, { renderTarget: reflRT as any }) : null;
    if (reflRT && reflRT !== nextRefl) reflRT.dispose();
    const changed = envRT !== nextRT || reflRT !== nextRefl; // texture nuove: i materiali vanno ricostruiti
    envRT = nextRT; reflRT = nextRefl;
    scene.environment = nextRT.texture;
    envTex = (nextRefl ?? nextRT).texture; seaTex = nextRefl?.texture ?? null;
    if (changed) {
      for (const m of shiny) { m.envMap = envTex; m.needsUpdate = true; }
      for (const m of seaMats) { m.envMap = seaTex; m.needsUpdate = true; } // senza: lastra rossa
    }
    for (const [o, parent, pos] of back) { o.position.copy(pos); if (parent) parent.add(o); else scene.add(o); }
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
    setTime,
    night: () => cur.night,
    wet: () => cur.wet,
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

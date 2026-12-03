// Prova a tempo (ticket 06): in guida libera c'è un portale di partenza a scacchi; passandoci sotto parte il tempo
// (partenza lanciata). Si passa per le porte in ordine, GIRI giri, poi medaglia e record. Tempo e porte si contano
// nel passo fisso: lo stesso giro dà lo stesso tempo su ogni dispositivo. Il giro migliore resta come fantasma.
import * as THREE from 'three/webgpu';
import type { Route } from './route';
import { buildCarMesh } from './carModel';
import { t } from './i18n';

const LAPS = 2, PASS = 13, LOST = 320, GHOST_EVERY = 3; // m per passare una porta, m per perdersi, passi per campione
type Pose = { x: number; y: number; z: number; yaw: number };
type Best = { steps: number; ghost: number[] };

export function createTimeTrial(route: Route, id: string, scene: THREE.Scene, level: (x: number, z: number) => number = () => 0) {
  const KEY = `inzaiamo.tt.${id}`;
  let best: Best | null = null;
  try { best = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* record illeggibile: si riparte */ }
  // Medaglie dalla lunghezza: media di 95 / 82 / 70 km/h (da ritarare guidando).
  const total = route.length * LAPS, medals = [26.4, 22.8, 19.4].map((v) => Math.round((total / v) * 60));

  const startGate = buildGate(scene, true), nextGate = buildGate(scene, false);
  const place = (g: THREE.Group, i: number) => {
    const { p, dir } = route.gates[i];
    g.position.set(p[0], level(p[0], p[1]), p[1]);
    g.rotation.y = Math.atan2(dir[0], dir[1]); // la fascia di traverso alla strada
  };
  place(startGate, 0);

  // Fantasma: la stessa auto, trasparente, che rigioca il record.
  const ghost = buildCarMesh('#ffffff');
  ghost.traverse((o) => {
    if (o instanceof THREE.Mesh) { o.castShadow = false; o.material = (o.material as THREE.Material).clone(); Object.assign(o.material, { transparent: true, opacity: 0.32, depthWrite: false }); }
  });
  ghost.visible = false;
  scene.add(ghost);

  let state: 'free' | 'run' | 'cool' = 'free', steps = 0, lap = 1, next = 1, cool = 0, rec: number[] = [];
  let result: { medal: number; steps: number; record: boolean } | null = null, lost = false;
  const dist = (pose: Pose, i: number) => Math.hypot(pose.x - route.gates[i].p[0], pose.z - route.gates[i].p[1]);

  return {
    /** Passo fisso. */
    step(pose: Pose) {
      if (state === 'cool' && ++cool > 300) state = 'free'; // 5 s prima che il portale riparta
      if (state === 'free') {
        if (dist(pose, 0) < PASS) { state = 'run'; steps = 0; lap = 1; next = 1; rec = []; result = null; lost = false; }
        return;
      }
      if (state !== 'run') return;
      if (steps % GHOST_EVERY === 0) rec.push(+pose.x.toFixed(2), +pose.y.toFixed(2), +pose.z.toFixed(2), +pose.yaw.toFixed(3));
      steps++;
      if (dist(pose, next) < PASS) {
        if (next === 0) {
          if (lap === LAPS) { // traguardo
            const record = !best || steps < best.steps;
            if (record) { best = { steps, ghost: rec }; try { localStorage.setItem(KEY, JSON.stringify(best)); } catch { /* pieno: il record vale per questa sessione */ } }
            result = { medal: medals.findIndex((m) => steps <= m), steps, record };
            state = 'cool'; cool = 0;
            return;
          }
          lap++;
        }
        next = (next + 1) % route.gates.length;
      } else if (dist(pose, next) > LOST) { state = 'cool'; cool = 0; lost = true; }
    },
    /** Ogni frame: porte, fantasma e testi dell'HUD. */
    frame(hud: { tt: HTMLElement; banner: HTMLElement }, alpha: number) {
      startGate.visible = state === 'free' || (state === 'run' && next === 0);
      nextGate.visible = state === 'run' && next !== 0;
      if (nextGate.visible) place(nextGate, next);
      // fantasma: campione del record all'istante corrente, interpolato
      ghost.visible = state === 'run' && !!best;
      if (ghost.visible) {
        const f = (steps + alpha) / GHOST_EVERY, i = Math.min(Math.floor(f), best!.ghost.length / 4 - 2), k = Math.min(1, f - i), g = best!.ghost;
        if (i >= 0) {
          const a = i * 4, b = a + 4, dy = Math.atan2(Math.sin(g[b + 3] - g[a + 3]), Math.cos(g[b + 3] - g[a + 3]));
          ghost.position.set(g[a] + (g[b] - g[a]) * k, g[a + 1] + (g[b + 1] - g[a + 1]) * k, g[a + 2] + (g[b + 2] - g[a + 2]) * k);
          ghost.rotation.set(0, g[a + 3] + dy * k, 0);
        }
      }
      const rec = best ? `${t.record} ${clock(best.steps)}` : t.noRecord;
      hud.tt.innerHTML = state === 'run'
        ? `<span>${t.lap} ${lap}/${LAPS}</span><b>${clock(steps)}</b><small>${rec}</small>`
        : `<span>${t.timeTrial}</span><small>${t.ttHint} · ${rec}</small>`;
      const show = state === 'cool' && cool < 270;
      hud.banner.classList.toggle('on', show);
      if (show) hud.banner.innerHTML = lost ? `${t.ttLost}<small>${t.ttHint}</small>`
        : `${result!.medal >= 0 ? t.medals[result!.medal] : t.finished} ${clock(result!.steps)}<small>${result!.record ? t.newRecord : rec}</small>`;
    },
    /** Per la minimappa: il giro e la prossima porta (in guida libera la partenza). */
    target: (): [number, number] => route.gates[state === 'run' ? next : 0].p,
    running: () => state === 'run',
    /** Dal menu: la prova in corso finisce senza tempo. */
    stop() { state = 'free'; result = null; lost = false; },
  };
}

function clock(steps: number) {
  const s = steps / 60, m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`;
}

// Porta: due pali e una fascia; quella di partenza a scacchi. Se ne vede una sola, la prossima.
export function buildGate(scene: THREE.Scene, start: boolean) {
  const g = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: '#ff6a00', emissive: '#ff6a00', emissiveIntensity: 0.35, roughness: 0.6 });
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, 0.5), orange); post.position.set(s * 8.5, 3, 0); g.add(post); }
  let mat: THREE.Material = orange;
  if (start) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 32;
    const x = c.getContext('2d')!;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; x.fillRect(i * 16, j * 16, 16, 16); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
  }
  const band = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.1, 0.25), mat); band.position.y = 6.2; g.add(band);
  g.traverse((o) => (o.castShadow = true));
  scene.add(g);
  return g;
}

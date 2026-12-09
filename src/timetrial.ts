// Prova a tempo (ticket 06): in guida libera c'è un portale di partenza a scacchi; passandoci sotto (o dal menu)
// l'auto va ferma dietro il portale e parte il countdown 3-2-1-VIA (ticket 40), poi il tempo. Si passa per le porte in ordine, GIRI giri, poi medaglia e record. Tempo e porte si contano
// nel passo fisso: lo stesso giro dà lo stesso tempo su ogni dispositivo. Il giro migliore resta come fantasma.
import * as THREE from 'three/webgpu';
import type { Route } from './route';
import { buildCarMesh } from './carModel';
import { t } from './i18n';
import { storage } from './platform';

const PASS = 13, LOST = 320; // m per passare una porta, m per perdersi su anello cittadino
/** Countdown della partenza (ticket 40), in passi fissi: 3, 2 e 1 da 60 passi, poi VIA. */
export const COUNT = 180, GO_SHOW = 50;
/** Cifra del countdown con `n` passi rimasti (3, 2, 1). */
export const countDigit = (n: number) => Math.ceil(n / 60);
/** Banner del countdown: numeri grandi, mai solo colore. */
export const countHtml = (n: number) => `<b class="count">${n > 0 ? countDigit(n) : t.go}</b>`;
type Pose = { x: number; y: number; z: number; yaw: number };
type Best = { steps: number; ghost: number[] };
/** Per le schede del menu: record in testo e stelle 0–3 (oro/argento/bronzo, 1°/2°/3° posto). */
export type EventSummary = { badge: string; won: boolean; stars: number };
export type TimeTrialOpts = {
  title?: string;
  hint?: string;
  medalSpeeds?: [number, number, number];
  lostDist?: number;
};

export function createTimeTrial(route: Route, id: string, scene: THREE.Scene, level: (x: number, z: number) => number = () => 0, opts: TimeTrialOpts = {}) {
  const KEY = `inzaiamo.tt.${id}`;
  const loop = route.loop !== false;
  const laps = loop ? 2 : 1;
  const lastGate = route.gates.length - 1;
  const finishGate = loop ? 0 : lastGate;
  const lostDist = opts.lostDist ?? (loop ? LOST : 460);
  const ghostEvery = loop ? 3 : 6; // 20 Hz in città, 10 Hz sulla salita da 7,3 km (metà spazio in storage)
  const title = opts.title ?? t.timeTrial;
  const hint = opts.hint ?? t.ttHint;

  let best: Best | null = null;
  try { best = JSON.parse(storage.get(KEY) ?? 'null'); } catch { /* record illeggibile: si riparte */ }
  // Medaglie dalla lunghezza: media di 95 / 82 / 70 km/h su circuito (personalizzabili per la salita).
  const speeds = opts.medalSpeeds ?? [26.4, 22.8, 19.4];
  const total = route.length * laps, medals = speeds.map((v) => Math.round((total / v) * 60));

  const startGate = buildGate(scene, true), nextGate = buildGate(scene, false);
  let placedStart = -1, placedNext = -1;
  const place = (g: THREE.Group, i: number) => {
    const { p, dir } = route.gates[i];
    g.position.set(p[0], level(p[0], p[1]), p[1]);
    g.rotation.y = Math.atan2(dir[0], dir[1]); // la fascia di traverso alla strada
  };
  place(startGate, 0); placedStart = 0;

  // Fantasma: la stessa auto, trasparente, che rigioca il record.
  const ghost = buildCarMesh('#ffffff');
  ghost.traverse((o) => {
    if (o instanceof THREE.Mesh) { o.castShadow = false; o.material = (o.material as THREE.Material).clone(); Object.assign(o.material, { transparent: true, opacity: 0.32, depthWrite: false }); }
  });
  ghost.visible = false;
  scene.add(ghost);

  let state: 'free' | 'count' | 'run' | 'cool' = 'free', steps = 0, lap = 1, next = 1, cool = 0, rec: number[] = [], count = 0;
  let grid: { x: number; z: number; yaw: number } | null = null;
  const arm = () => {
    const { p, dir } = route.gates[0];
    state = 'count'; count = COUNT; result = null; lost = false;
    grid = { x: p[0] - dir[0] * 10, z: p[1] - dir[1] * 10, yaw: Math.atan2(dir[0], dir[1]) }; // 10 m dietro il portale
  };
  let result: { medal: number; steps: number; record: boolean } | null = null, lost = false;
  const dist = (pose: Pose, i: number) => Math.hypot(pose.x - route.gates[i].p[0], pose.z - route.gates[i].p[1]);
  const saveBest = (b: Best) => {
    try { storage.set(KEY, JSON.stringify(b)); }
    catch { try { storage.set(KEY, JSON.stringify({ steps: b.steps, ghost: [] })); } catch { /* quota esaurita */ } }
  };

  return {
    /** Passo fisso. */
    step(pose: Pose) {
      if (state === 'cool' && ++cool > 300) state = 'free'; // 5 s prima che il portale riparta
      if (state === 'free') {
        if (dist(pose, 0) < PASS) arm();
        return;
      }
      if (state === 'count') {
        if (--count <= 0) { state = 'run'; steps = 0; lap = 1; next = 1; rec = []; }
        return;
      }
      if (state !== 'run') return;
      if (steps % ghostEvery === 0) rec.push(+pose.x.toFixed(2), +pose.y.toFixed(2), +pose.z.toFixed(2), +pose.yaw.toFixed(3));
      steps++;
      if (dist(pose, next) < PASS) {
        if (next === finishGate) {
          if (lap === laps) { // traguardo
            const record = !best || steps < best.steps;
            if (record) { best = { steps, ghost: rec }; saveBest(best); }
            result = { medal: medals.findIndex((m) => steps <= m), steps, record };
            state = 'cool'; cool = 0;
            return;
          }
          lap++;
        }
        next = loop ? (next + 1) % route.gates.length : next + 1;
      } else if (dist(pose, next) > lostDist) { state = 'cool'; cool = 0; lost = true; }
    },
    /** Ogni frame: porte, fantasma e testi dell'HUD. */
    frame(hud: { tt: HTMLElement; banner: HTMLElement }, alpha: number) {
      const atCheckered = state === 'free' || (state === 'run' && next === finishGate);
      startGate.visible = atCheckered;
      if (atCheckered) {
        const si = state === 'run' ? finishGate : 0;
        if (placedStart !== si) { place(startGate, si); placedStart = si; }
      }
      nextGate.visible = state === 'run' && next !== finishGate;
      if (nextGate.visible && placedNext !== next) { place(nextGate, next); placedNext = next; }
      // fantasma: campione del record all'istante corrente, interpolato
      ghost.visible = state === 'run' && !!best && best.ghost.length >= 8;
      if (ghost.visible) {
        const f = (steps + alpha) / ghostEvery, i = Math.min(Math.floor(f), best!.ghost.length / 4 - 2), k = Math.min(1, f - i), g = best!.ghost;
        if (i >= 0) {
          const a = i * 4, b = a + 4, dy = Math.atan2(Math.sin(g[b + 3] - g[a + 3]), Math.cos(g[b + 3] - g[a + 3]));
          ghost.position.set(g[a] + (g[b] - g[a]) * k, g[a + 1] + (g[b + 1] - g[a + 1]) * k, g[a + 2] + (g[b + 2] - g[a + 2]) * k);
          ghost.rotation.set(0, g[a + 3] + dy * k, 0);
        }
      }
      const rec = best ? `${t.record} ${clock(best.steps)}` : t.noRecord;
      setHtml(hud.tt, state === 'run'
        ? loop
          ? `<span>${t.lap} ${lap}/${laps}</span><b>${clock(steps)}</b><small>${rec}</small>`
          : `<span>${title} · ${Math.min(next, lastGate)}/${lastGate}</span><b>${clock(steps)}</b><small>${rec}</small>`
        : `<span>${title}</span><small>${hint} · ${rec}</small>`);
      const counting = state === 'count' || (state === 'run' && steps < GO_SHOW);
      const show = (state === 'cool' && cool < 270) || counting;
      hud.banner.classList.toggle('on', show);
      if (counting) setHtml(hud.banner, countHtml(state === 'count' ? count : 0));
      else if (show) setHtml(hud.banner, lost ? `${t.ttLost}<small>${hint}</small>`
        : `${result!.medal >= 0 ? t.medals[result!.medal] : t.finished} ${clock(result!.steps)}<small>${result!.record ? t.newRecord : rec}</small>`);
    },
    /** Per la minimappa: la prossima porta (in guida libera la partenza). */
    target: (): [number, number] => route.gates[state === 'run' ? next : 0].p,
    running: () => state === 'run',
    busy: () => state !== 'free',
    /** Dal menu: auto in griglia e countdown (ticket 40). */
    arm,
    /** Una volta sola dopo arm(): dove mettere ferma l'auto del giocatore. */
    grid: () => { const g = grid; grid = null; return g; },
    /** Countdown in corso: passi rimasti (0 = no). L'auto resta frenata, il motore sale di giri. */
    counting: () => (state === 'count' ? count : 0),
    /** Medaglia e record salvati per le schede del menu. */
    summary: (): EventSummary | null => {
      if (!best) return null;
      const m = medals.findIndex((lim) => best!.steps <= lim);
      return m >= 0
        ? { badge: `${t.medals[m]} · ${clock(best.steps)}`, won: true, stars: 3 - m }
        : { badge: `${t.record} ${clock(best.steps)}`, won: false, stars: 0 };
    },
    /** Dal menu: la prova in corso finisce senza tempo. */
    stop() { state = 'free'; result = null; lost = false; if (placedStart !== 0) { place(startGate, 0); placedStart = 0; } },
  };
}

function clock(steps: number) {
  const s = steps / 60, m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`;
}

// Porta: due pali e una fascia; quella di partenza a scacchi. Se ne vede una sola, la prossima.
/** HUD a ogni frame: riscrive l'HTML solo se cambia (prima 4 eventi × innerHTML a frame = parsing e layout continui). */
const shownHtml = new WeakMap<HTMLElement, string>();
export function setHtml(el: HTMLElement, html: string) {
  if (shownHtml.get(el) !== html) { el.innerHTML = html; shownHtml.set(el, html); }
}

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

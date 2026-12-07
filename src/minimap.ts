// Minimappa in basso a sinistra: terraferma e strade OSM disegnate una volta in un'immagine (1 px = 2 m), poi a ogni
// frame solo ritagliata in un cerchio, centrata sull'auto e ruotata col muso in alto. Si allarga con la velocità.
import type * as THREE from 'three/webgpu';
import type { CityData } from './city';

// px dell'immagine per metro. ponytail: con Erice l'immagine è ~3600×2200 (8 Mpx, sotto il limite iOS di 16,7);
// per altre città, a tessere.
const S = 0.3;

export function createMinimap(data: CityData, el: HTMLCanvasElement) {
  // Estensione: le strade più un margine (la costa OSM chiude il poligono di terra molto più in là).
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const r of data.roads) for (const [x, z] of r.pts) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  x0 -= 600; z0 -= 600; x1 += 600; z1 += 600;
  const map = document.createElement('canvas');
  map.width = Math.ceil((x1 - x0) * S); map.height = Math.ceil((z1 - z0) * S);
  const m = map.getContext('2d')!;
  const px = ([x, z]: [number, number]): [number, number] => [(x - x0) * S, (z - z0) * S];
  m.fillStyle = 'rgb(255 255 255 / 0.14)';
  for (const poly of data.land ?? []) {
    m.beginPath();
    poly.forEach((p, i) => (i ? m.lineTo(...px(p)) : m.moveTo(...px(p))));
    m.fill();
  }
  m.strokeStyle = 'rgb(255 255 255 / 0.85)'; m.lineCap = m.lineJoin = 'round';
  for (const r of [...data.roads].sort((a, b) => a.w - b.w)) { // le larghe sopra
    m.lineWidth = Math.max(r.w, 6) * S;
    m.beginPath();
    r.pts.forEach((p, i) => (i ? m.lineTo(...px(p)) : m.moveTo(...px(p))));
    m.stroke();
  }

  const ctx = el.getContext('2d')!;
  const citta = getComputedStyle(document.documentElement).getPropertyValue('--citta').trim() || '#ff6a00';
  let range = 200; // metri dal centro al bordo
  let lastKey = '', lastDraw = 0;
  let route: [number, number][] | null = null, routeLoop = true;

  return {
    /** Ogni frame: posizione dell'auto, direzione del muso sul piano (x, z) e velocità in m/s. */
    /** Percorso attivo (anello chiuso o salita da punto a punto), disegnato sopra le strade nel colore città. */
    setRoute(pts: [number, number][] | null, loop = true) { route = pts; routeLoop = loop; },
    update(p: THREE.Vector3, fwd: THREE.Vector3, speed: number, target?: [number, number], rivals: [number, number][] = []) {
      const dpr = Math.min(devicePixelRatio, 2), size = Math.round(el.clientWidth * dpr);
      if (!size) return;
      if (el.width !== size) el.width = el.height = size;
      range += (160 + Math.min(Math.abs(speed), 60) * 3 - range) * 0.05;
      // Misura sul telefono (ticket 31): l'HUD costava 25 fps anche da fermi e la minimappa era l'unica parte ridisegnata a
      // ogni frame. Ora si ridisegna solo se qualcosa si è mosso di mezzo pixel, e al massimo 30 volte al secondo.
      const now = performance.now(), key = `${size}|${route?.length}|${Math.round(p.x * 4)}|${Math.round(p.z * 4)}|${Math.round(Math.atan2(fwd.z, fwd.x) * 300)}|${Math.round(range)}|${target}|${rivals.map((r) => r.map(Math.round)).join()}`;
      if (key === lastKey || now - lastDraw < 30) return;
      lastKey = key; lastDraw = now;
      const r = size / 2, k = r / range / S; // px della minimappa per px dell'immagine
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath(); ctx.arc(r, r, r, 0, Math.PI * 2); ctx.clip();
      const cy = r * 1.25; // auto sotto il centro: si vede più strada davanti che dietro
      const rot = -Math.PI / 2 - Math.atan2(fwd.z, fwd.x);
      ctx.translate(r, cy); ctx.rotate(rot); ctx.scale(k, k);
      ctx.drawImage(map, -(p.x - x0) * S, -(p.z - z0) * S); // da qui 1 unità = 1 px dell'immagine, origine sull'auto
      if (route) {
        ctx.strokeStyle = citta; ctx.lineWidth = 4 * dpr / k; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        route.forEach(([x, z], i) => (i ? ctx.lineTo((x - p.x) * S, (z - p.z) * S) : ctx.moveTo((x - p.x) * S, (z - p.z) * S)));
        if (routeLoop) ctx.closePath();
        ctx.stroke();
      }
      if (target) { // prossima porta: anello bianco pieno di nero, forma diversa dalla freccia
        ctx.beginPath(); ctx.arc((target[0] - p.x) * S, (target[1] - p.z) * S, 5 * dpr / k, 0, Math.PI * 2);
        ctx.fillStyle = '#111'; ctx.fill(); ctx.lineWidth = 2.5 * dpr / k; ctx.strokeStyle = '#fff'; ctx.stroke();
      }
      for (const [x, z] of rivals) { // rivali: quadratini bianchi bordati di nero
        const w = 6 * dpr / k;
        ctx.fillStyle = '#fff'; ctx.fillRect((x - p.x) * S - w / 2, (z - p.z) * S - w / 2, w, w);
        ctx.lineWidth = 1.5 * dpr / k; ctx.strokeStyle = '#111'; ctx.strokeRect((x - p.x) * S - w / 2, (z - p.z) * S - w / 2, w, w);
      }
      ctx.restore();
      // Nord: una N sul bordo, dove punta il nord (-z) nella mappa ruotata.
      const na = rot - Math.PI / 2, nr = r - 11 * dpr;
      ctx.font = `italic 700 ${11 * dpr}px 'Saira HUD', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText('N', r + Math.cos(na) * nr, r + Math.sin(na) * nr);
      // Auto: freccia del colore città con bordo bianco (la forma dice "sei qui", non il colore).
      ctx.translate(r, cy); ctx.scale(dpr, dpr);
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-7, 7); ctx.closePath();
      ctx.fillStyle = citta; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    },
  };
}

// Segnaletica stradale italiana e guardrail SP31 (ticket 21):
// - Atlante 1024x1024 (4x4 celle) con figure conformi al Codice della Strada italiano (D.P.R. 495/1992, pubblico
//   dominio art. 5 L. 633/1941), disegnato su CanvasTexture (0 KB di asset immagine extra, fallback trasparente in Node).
// - La cella (0,0) è il grigio acciaio dei lampioni e dei pali: lampioni e cartelli condividono UN SOLO BatchedMesh
//   e UN SOLO MeshStandardNodeMaterial (+0 draw call).
// - I guardrail metallici W-beam sui tratti esposti a valle della SP31 escono come posizione+colore da unire alla sola
//   mesh grafica delle strade in salita (+0 draw call, fisica/salita.bin invariati).
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uv, texture, float, step, mix, max, smoothstep } from 'three/tsl';
import { nightMix } from './facades';

export const SIGN = {
  STEEL: 0,
  LIMIT50: 1,
  NO_ENTRY: 2,
  STOP: 3,
  CURVE_R: 4,
  CURVE_L: 5,
  HAIRPINS: 6,
  PED_WARN: 7,
  PED_BLUE: 8,
  ONEWAY: 9,
  YIELD: 10,
  LIMIT30: 11,
  CHEVRON: 12,
  TOWN_ERICE: 13,
  TOWN_TRAPANI: 14,
  DIR_ERICE: 15,
  DIR_CENTRO: 16,
  DIR_PORTO: 17,
  DIR_FUNIVIA: 18,
  DIR_ERICE_VETTA: 19,
  DIR_SALINE: 20,
  TL_GREEN: 21,
  TL_RED: 22,
  TL_HOUSING: 23,
} as const;

export type SignKind = (typeof SIGN)[keyof typeof SIGN];
export type SignPlacement = { x: number; z: number; yaw: number; y: number; kind: SignKind };
export type GuardSpan = { pts: [number, number, number][]; ns: [number, number][]; side: number; hw: number; sideW: number };

const GRID = 5;
const CELL_PX = 256;
const ATLAS_PX = GRID * CELL_PX;
const PAD = 0.006; // margine UV per evitare bleeding tra celle nei mipmap

function cellUV(kind: SignKind) {
  const col = kind % GRID, row = Math.floor(kind / GRID);
  const u0 = col / GRID + PAD, u1 = (col + 1) / GRID - PAD;
  const v0 = 1 - (row + 1) / GRID + PAD, v1 = 1 - row / GRID - PAD;
  return { u0, u1, v0, v1 };
}

/** Mappa tutte le UV di una geometria sul centro di una cella dell'atlante. */
function mapToCellUV(geo: THREE.BufferGeometry, kind: SignKind) {
  const { u0, u1, v0, v1 } = cellUV(kind);
  const cu = (u0 + u1) * 0.5, cv = (v0 + v1) * 0.5;
  const n = geo.getAttribute('position').count;
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { out[i * 2] = cu; out[i * 2 + 1] = cv; }
  geo.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  return geo;
}

/** Mappa tutte le UV di una geometria sul centro della cella acciaio (0,0) dell'atlante. */
export function mapToSteelUV(geo: THREE.BufferGeometry) {
  return mapToCellUV(geo, SIGN.STEEL);
}

/** Atlante segnaletica italiana 1024x1024 (D.P.R. 495/1992, art. 5 L. 633/1941). */
function buildSignAtlas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const RED = '#c81d25', BLUE = '#0e52a0', INK = '#16181c', WHITE = '#f4f4ef', STEEL = '#4a5055';

  const cell = (kind: SignKind, draw: (c: CanvasRenderingContext2D, s: number) => void) => {
    const col = kind % GRID, row = Math.floor(kind / GRID);
    ctx.save();
    ctx.beginPath();
    ctx.rect(col * CELL_PX, row * CELL_PX, CELL_PX, CELL_PX);
    ctx.clip();
    ctx.translate(col * CELL_PX, row * CELL_PX);
    draw(ctx, CELL_PX);
    ctx.restore();
  };

  const disc = (c: CanvasRenderingContext2D, s: number, fill: string, ring?: string) => {
    c.fillStyle = ring ?? fill;
    c.fillRect(0, 0, s, s);
    if (ring) {
      c.fillStyle = fill;
      c.beginPath(); c.arc(s / 2, s / 2, s * 0.36, 0, Math.PI * 2); c.fill();
    }
  };

  const triangle = (c: CanvasRenderingContext2D, s: number, down = false) => {
    c.fillStyle = RED;
    c.fillRect(0, 0, s, s);
    c.fillStyle = WHITE;
    c.beginPath();
    if (!down) {
      c.moveTo(s * 0.5, s * 0.23);
      c.lineTo(s * 0.81, s * 0.80);
      c.lineTo(s * 0.19, s * 0.80);
    } else {
      c.moveTo(s * 0.19, s * 0.20);
      c.lineTo(s * 0.81, s * 0.20);
      c.lineTo(s * 0.5, s * 0.77);
    }
    c.closePath();
    c.fill();
  };

  // (0,0) Acciaio pali lampioni, sostegni e retro cartelli
  cell(SIGN.STEEL, (c, s) => { c.fillStyle = STEEL; c.fillRect(0, 0, s, s); });

  // (1,0) Limite 50 km/h (Fig. II 50)
  cell(SIGN.LIMIT50, (c, s) => {
    disc(c, s, WHITE, RED);
    c.fillStyle = INK;
    c.font = '800 112px sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('50', s / 2, s * 0.53);
  });

  // (2,0) Divieto di accesso (Fig. II 47)
  cell(SIGN.NO_ENTRY, (c, s) => {
    disc(c, s, RED);
    c.fillStyle = WHITE;
    c.fillRect(s * 0.17, s * 0.42, s * 0.66, s * 0.16);
  });

  // (3,0) STOP (Fig. II 37)
  cell(SIGN.STOP, (c, s) => {
    c.fillStyle = RED; c.fillRect(0, 0, s, s);
    c.strokeStyle = WHITE; c.lineWidth = 10;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = s / 2 + Math.cos(a) * s * 0.44, y = s / 2 + Math.sin(a) * s * 0.44;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath(); c.stroke();
    c.fillStyle = WHITE;
    c.font = '800 72px sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('STOP', s / 2, s * 0.52);
  });

  // (0,1) Curva pericolosa a destra (Fig. II 4)
  cell(SIGN.CURVE_R, (c, s) => {
    triangle(c, s);
    c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 16; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(s * 0.44, s * 0.74); c.lineTo(s * 0.44, s * 0.55); c.quadraticCurveTo(s * 0.44, s * 0.45, s * 0.58, s * 0.45); c.stroke();
    c.beginPath(); c.moveTo(s * 0.65, s * 0.45); c.lineTo(s * 0.53, s * 0.36); c.lineTo(s * 0.53, s * 0.54); c.closePath(); c.fill();
  });

  // (1,1) Curva pericolosa a sinistra (Fig. II 5)
  cell(SIGN.CURVE_L, (c, s) => {
    triangle(c, s);
    c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 16; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(s * 0.56, s * 0.74); c.lineTo(s * 0.56, s * 0.55); c.quadraticCurveTo(s * 0.56, s * 0.45, s * 0.42, s * 0.45); c.stroke();
    c.beginPath(); c.moveTo(s * 0.35, s * 0.45); c.lineTo(s * 0.47, s * 0.36); c.lineTo(s * 0.47, s * 0.54); c.closePath(); c.fill();
  });

  // (2,1) Doppia curva / tornanti (Fig. II 6)
  cell(SIGN.HAIRPINS, (c, s) => {
    triangle(c, s);
    c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 14; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(s * 0.43, s * 0.75);
    c.lineTo(s * 0.43, s * 0.63);
    c.lineTo(s * 0.57, s * 0.55);
    c.lineTo(s * 0.45, s * 0.45);
    c.lineTo(s * 0.53, s * 0.37);
    c.stroke();
  });

  // (3,1) Pericolo attraversamento pedonale (Fig. II 13)
  cell(SIGN.PED_WARN, (c, s) => {
    triangle(c, s);
    c.fillStyle = INK;
    for (let i = 0; i < 4; i++) c.fillRect(s * (0.31 + i * 0.11), s * 0.71, s * 0.06, s * 0.06);
    c.beginPath(); c.arc(s * 0.51, s * 0.44, 10, 0, Math.PI * 2); c.fill();
    c.strokeStyle = INK; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(s * 0.51, s * 0.50); c.lineTo(s * 0.50, s * 0.62);
    c.moveTo(s * 0.43, s * 0.57); c.lineTo(s * 0.59, s * 0.55);
    c.moveTo(s * 0.50, s * 0.62); c.lineTo(s * 0.43, s * 0.70);
    c.moveTo(s * 0.50, s * 0.62); c.lineTo(s * 0.57, s * 0.70);
    c.stroke();
  });

  // (0,2) Attraversamento pedonale blu (Fig. II 303)
  cell(SIGN.PED_BLUE, (c, s) => {
    c.fillStyle = BLUE; c.fillRect(0, 0, s, s);
    c.strokeStyle = WHITE; c.lineWidth = 8; c.strokeRect(12, 12, s - 24, s - 24);
    c.fillStyle = WHITE;
    c.beginPath(); c.moveTo(s * 0.5, s * 0.16); c.lineTo(s * 0.85, s * 0.83); c.lineTo(s * 0.15, s * 0.83); c.closePath(); c.fill();
    c.fillStyle = INK;
    for (let i = 0; i < 4; i++) c.fillRect(s * (0.29 + i * 0.12), s * 0.72, s * 0.07, s * 0.08);
    c.beginPath(); c.arc(s * 0.51, s * 0.40, 12, 0, Math.PI * 2); c.fill();
    c.strokeStyle = INK; c.lineWidth = 10; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(s * 0.51, s * 0.47); c.lineTo(s * 0.49, s * 0.61);
    c.moveTo(s * 0.41, s * 0.55); c.lineTo(s * 0.61, s * 0.53);
    c.moveTo(s * 0.49, s * 0.61); c.lineTo(s * 0.41, s * 0.71);
    c.moveTo(s * 0.49, s * 0.61); c.lineTo(s * 0.58, s * 0.71);
    c.stroke();
  });

  // (1,2) Senso unico parallelo (Fig. II 348)
  cell(SIGN.ONEWAY, (c, s) => {
    c.fillStyle = BLUE; c.fillRect(0, 0, s, s);
    c.strokeStyle = WHITE; c.lineWidth = 8; c.strokeRect(12, 12, s - 24, s - 24);
    c.fillStyle = WHITE;
    c.fillRect(s * 0.18, s * 0.42, s * 0.42, s * 0.16);
    c.beginPath(); c.moveTo(s * 0.84, s * 0.50); c.lineTo(s * 0.56, s * 0.25); c.lineTo(s * 0.56, s * 0.75); c.closePath(); c.fill();
  });

  // (2,2) Dare precedenza (Fig. II 36)
  cell(SIGN.YIELD, (c, s) => { triangle(c, s, true); });

  // (3,2) Limite 30 km/h (centro storico / Erice)
  cell(SIGN.LIMIT30, (c, s) => {
    disc(c, s, WHITE, RED);
    c.fillStyle = INK;
    c.font = '800 112px sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('30', s / 2, s * 0.53);
  });

  // (0,3) Delineatore curva stretta / tornante >>> (Fig. II 463)
  cell(SIGN.CHEVRON, (c, s) => {
    c.fillStyle = INK; c.fillRect(0, 0, s, s);
    c.fillStyle = WHITE;
    for (let i = 0; i < 3; i++) {
      const ox = s * (0.04 + i * 0.31);
      c.beginPath();
      c.moveTo(ox + s * 0.04, s * 0.12);
      c.lineTo(ox + s * 0.18, s * 0.12);
      c.lineTo(ox + s * 0.30, s * 0.50);
      c.lineTo(ox + s * 0.18, s * 0.88);
      c.lineTo(ox + s * 0.04, s * 0.88);
      c.lineTo(ox + s * 0.16, s * 0.50);
      c.closePath();
      c.fill();
    }
  });

  // (1,3) Inizio centro abitato ERICE (Fig. II 273)
  cell(SIGN.TOWN_ERICE, (c, s) => {
    c.fillStyle = WHITE; c.fillRect(0, 0, s, s);
    c.strokeStyle = INK; c.lineWidth = 10; c.strokeRect(12, 12, s - 24, s - 24);
    c.fillStyle = INK;
    c.font = '800 66px sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('ERICE', s / 2, s * 0.42);
    c.font = '700 32px sans-serif';
    c.fillText('m 751 s.l.m.', s / 2, s * 0.72);
  });

  // (2,3) Inizio centro abitato TRAPANI (Fig. II 273)
  cell(SIGN.TOWN_TRAPANI, (c, s) => {
    c.fillStyle = WHITE; c.fillRect(0, 0, s, s);
    c.strokeStyle = INK; c.lineWidth = 10; c.strokeRect(12, 12, s - 24, s - 24);
    c.fillStyle = INK;
    c.font = '800 48px sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('TRAPANI', s / 2, s * 0.50);
  });

  // (3,3) Indicazione ERICE SP31 (blu extraurbano italiano)
  cell(SIGN.DIR_ERICE, (c, s) => {
    c.fillStyle = BLUE; c.fillRect(0, 0, s, s);
    c.strokeStyle = WHITE; c.lineWidth = 8; c.strokeRect(12, 12, s - 24, s - 24);
    c.fillStyle = WHITE;
    c.font = '800 54px sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('ERICE ↑', s / 2, s * 0.38);
    c.fillStyle = '#f4c430';
    c.font = '800 34px sans-serif';
    c.fillText('SP 31', s / 2, s * 0.72);
  });

  // Cartelli direzionali locali (Milestone 1): ad alto contrasto per leggibilità ad alta velocità
  const BROWN = '#6c4220', AMBER = '#f4c430';

  // (16) CENTRO STORICO (bianco urbano con fascia marrone turistica)
  cell(SIGN.DIR_CENTRO, (c, s) => {
    c.fillStyle = WHITE; c.fillRect(0, 0, s, s);
    c.strokeStyle = INK; c.lineWidth = 9; c.strokeRect(10, 10, s - 20, s - 20);
    c.fillStyle = BROWN; c.fillRect(16, 16, s - 32, s * 0.24);
    c.fillStyle = WHITE; c.font = '800 28px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('TRAPANI', s / 2, s * 0.20);
    c.fillStyle = INK; c.font = '800 42px sans-serif';
    c.fillText('CENTRO', s / 2, s * 0.52);
    c.font = '800 38px sans-serif';
    c.fillText('STORICO ↑', s / 2, s * 0.78);
  });

  // (17) PORTO / IMBARCO EGADI (blu marittimo con icona traghetto)
  cell(SIGN.DIR_PORTO, (c, s) => {
    c.fillStyle = BLUE; c.fillRect(0, 0, s, s);
    c.strokeStyle = WHITE; c.lineWidth = 8; c.strokeRect(10, 10, s - 20, s - 20);
    c.fillStyle = WHITE; c.font = '800 46px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('PORTO ↑', s / 2, s * 0.34);
    c.fillStyle = AMBER; c.font = '800 27px sans-serif';
    c.fillText('IMBARCO EGADI', s / 2, s * 0.64);
    // Sagoma stilizzata nave/aliscafo
    c.fillStyle = WHITE;
    c.beginPath(); c.moveTo(s * 0.28, s * 0.84); c.lineTo(s * 0.72, s * 0.84); c.lineTo(s * 0.78, s * 0.76); c.lineTo(s * 0.22, s * 0.76); c.closePath(); c.fill();
  });

  // (18) FUNIVIA ERICE (marrone turistico con icona cabina)
  cell(SIGN.DIR_FUNIVIA, (c, s) => {
    c.fillStyle = BROWN; c.fillRect(0, 0, s, s);
    c.strokeStyle = WHITE; c.lineWidth = 8; c.strokeRect(10, 10, s - 20, s - 20);
    c.fillStyle = WHITE; c.font = '800 44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('FUNIVIA ↑', s / 2, s * 0.36);
    c.fillStyle = AMBER; c.font = '800 34px sans-serif';
    c.fillText('ERICE', s / 2, s * 0.66);
    c.strokeStyle = WHITE; c.lineWidth = 5;
    c.beginPath(); c.moveTo(s * 0.18, s * 0.86); c.lineTo(s * 0.82, s * 0.76); c.stroke();
  });

  // (19) ERICE VETTA SP31 (blu extraurbano con badge giallo)
  cell(SIGN.DIR_ERICE_VETTA, (c, s) => {
    c.fillStyle = BLUE; c.fillRect(0, 0, s, s);
    c.strokeStyle = WHITE; c.lineWidth = 8; c.strokeRect(10, 10, s - 20, s - 20);
    c.fillStyle = WHITE; c.font = '800 42px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('ERICE VETTA', s / 2, s * 0.34);
    c.fillStyle = AMBER; c.fillRect(s * 0.28, s * 0.54, s * 0.44, s * 0.28);
    c.fillStyle = INK; c.font = '800 34px sans-serif';
    c.fillText('SP 31 ↑', s / 2, s * 0.69);
  });

  // (20) SALINE DI TRAPANI (marrone turistico)
  cell(SIGN.DIR_SALINE, (c, s) => {
    c.fillStyle = BROWN; c.fillRect(0, 0, s, s);
    c.strokeStyle = WHITE; c.lineWidth = 8; c.strokeRect(10, 10, s - 20, s - 20);
    c.fillStyle = WHITE; c.font = '800 44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('SALINE', s / 2, s * 0.36);
    c.fillStyle = AMBER; c.font = '800 30px sans-serif';
    c.fillText('DI TRAPANI →', s / 2, s * 0.68);
  });

  // (21, 22) Lanterne semaforiche (verde / rosso accesi; usati anche in emissiveNode in TSL)
  const drawLantern = (c: CanvasRenderingContext2D, s: number, greenLit: boolean) => {
    c.fillStyle = '#181b1f'; c.fillRect(0, 0, s, s);
    c.strokeStyle = '#333840'; c.lineWidth = 8; c.strokeRect(10, 10, s - 20, s - 20);
    const drawLens = (cy: number, col: string, lit: boolean) => {
      c.fillStyle = '#0d0f12';
      c.beginPath(); c.arc(s / 2, cy, s * 0.145, 0, Math.PI * 2); c.fill();
      c.fillStyle = col;
      c.beginPath(); c.arc(s / 2, cy, s * 0.118, 0, Math.PI * 2); c.fill();
      if (lit) {
        c.fillStyle = '#ffffff';
        c.globalAlpha = 0.42;
        c.beginPath(); c.arc(s / 2, cy, s * 0.06, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
      }
    };
    drawLens(s * 0.21, greenLit ? '#260b0a' : '#ff2b20', !greenLit);
    drawLens(s * 0.50, '#2b2009', false);
    drawLens(s * 0.79, greenLit ? '#20ff66' : '#092413', greenLit);
  };
  cell(SIGN.TL_GREEN, (c, s) => drawLantern(c, s, true));
  cell(SIGN.TL_RED, (c, s) => drawLantern(c, s, false));
  cell(SIGN.TL_HOUSING, (c, s) => { c.fillStyle = '#1e2228'; c.fillRect(0, 0, s, s); });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Unico materiale condiviso tra lampioni, cartelli stradali e semafori (+0 draw call). */
export function createStreetHardwareMaterial() {
  const tex = buildSignAtlas();
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0.25 });
  const u = uv();
  // Cella acciaio (0,0) su griglia 5x5: u < 0.2 && v > 0.8
  const isSteel = step(u.x, 0.2).mul(step(0.8, u.y));
  // Riga semafori (row 4, v < 0.2): celle 21-22 (lanterne, u in 0.2..0.6) e 23 (scocca, u > 0.6)
  const isTLLens = step(0.2, u.x).mul(step(u.x, 0.6)).mul(step(u.y, 0.2));
  const isTLBox = step(0.6, u.x).mul(step(u.y, 0.2));
  if (tex) mat.colorNode = texture(tex, u);
  else mat.color = new THREE.Color('#4a5055');
  mat.roughnessNode = mix(mix(float(0.36), float(0.60), isSteel), float(0.48), max(isTLLens, isTLBox));
  mat.metalnessNode = mix(mix(float(0.06), float(0.48), isSteel), float(0.18), isTLBox);
  if (tex) {
    const texRgb = texture(tex, u).rgb;
    const isSign = float(1).sub(isSteel).sub(isTLLens).sub(isTLBox).max(0);
    // Pellicola retroriflettente di sera sui cartelli + lanterne semaforiche accese giorno e notte!
    const lensGlow = isTLLens.mul(smoothstep(0.22, 0.48, max(texRgb.r, texRgb.g)));
    const signEm = texRgb.mul(isSign).mul(nightMix).mul(0.30);
    const tlEm = texRgb.mul(lensGlow).mul(mix(float(1.7), float(3.8), nightMix));
    mat.emissiveNode = signEm.add(tlEm);
  }
  return mat;
}

/** Geometria poligonale 3D per ogni tipo di cartello (+ palo in acciaio, faccia frontale verso +Z, retro acciaio verso -Z). */
export function buildSignGeometries(): Map<SignKind, THREE.BufferGeometry> {
  const map = new Map<SignKind, THREE.BufferGeometry>();

  const makeFace = (shape: 'disc' | 'tri' | 'triDown' | 'oct' | 'sq' | 'wide', kind: SignKind, yCenter: number, w: number, h: number) => {
    const { u0, u1, v0, v1 } = cellUV(kind);
    const mapU = (nx: number) => u0 + nx * (u1 - u0);
    const mapV = (ny: number) => v0 + ny * (v1 - v0);

    let pts2: [number, number][] = [];
    if (shape === 'disc') {
      const N = 12;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        pts2.push([Math.cos(a) * 0.5, Math.sin(a) * 0.5]);
      }
    } else if (shape === 'oct') {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        pts2.push([Math.cos(a) * 0.5, Math.sin(a) * 0.5]);
      }
    } else if (shape === 'tri') {
      pts2 = [[0, 0.5], [-0.5, -0.44], [0.5, -0.44]];
    } else if (shape === 'triDown') {
      pts2 = [[-0.5, 0.44], [0.5, 0.44], [0, -0.5]];
    } else {
      pts2 = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    }

    const pos: number[] = [], uvs: number[] = [];
    const pushFront = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => {
      pos.push(ax * w, yCenter + ay * h, 0.04, bx * w, yCenter + by * h, 0.04, cx * w, yCenter + cy * h, 0.04);
      uvs.push(mapU(ax + 0.5), mapV(ay + 0.5), mapU(bx + 0.5), mapV(by + 0.5), mapU(cx + 0.5), mapV(cy + 0.5));
    };
    const pushBack = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => {
      pos.push(ax * w, yCenter + ay * h, 0.025, cx * w, yCenter + cy * h, 0.025, bx * w, yCenter + by * h, 0.025);
      uvs.push(0.1, 0.9, 0.1, 0.9, 0.1, 0.9);
    };

    // Assicura avvolgimento CCW su +Z (triangolazione a ventaglio attorno al centro).
    let area = 0;
    for (let i = 0; i < pts2.length; i++) {
      const a = pts2[i], b = pts2[(i + 1) % pts2.length];
      area += a[0] * b[1] - b[0] * a[1];
    }
    const ring = area >= 0 ? pts2 : [...pts2].reverse();
    for (let i = 1; i + 1 < ring.length; i++) {
      pushFront(ring[0][0], ring[0][1], ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]);
      pushBack(ring[0][0], ring[0][1], ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return g;
  };

  const makeSign = (kind: SignKind, shape: 'disc' | 'tri' | 'triDown' | 'oct' | 'sq' | 'wide', w: number, h: number, poleH = 2.65, twinPole = false) => {
    const parts: THREE.BufferGeometry[] = [];
    if (twinPole) {
      parts.push(mapToSteelUV(new THREE.CylinderGeometry(0.032, 0.036, poleH, 5).translate(-w * 0.34, poleH / 2, 0).toNonIndexed()));
      parts.push(mapToSteelUV(new THREE.CylinderGeometry(0.032, 0.036, poleH, 5).translate(w * 0.34, poleH / 2, 0).toNonIndexed()));
    } else {
      parts.push(mapToSteelUV(new THREE.CylinderGeometry(0.032, 0.038, poleH, 5).translate(0, poleH / 2, 0).toNonIndexed()));
    }
    parts.push(makeFace(shape, kind, poleH - h * 0.35, w, h));
    const merged = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    map.set(kind, merged);
  };

  makeSign(SIGN.LIMIT50, 'disc', 0.88, 0.88, 2.55);
  makeSign(SIGN.LIMIT30, 'disc', 0.88, 0.88, 2.55);
  makeSign(SIGN.NO_ENTRY, 'disc', 0.88, 0.88, 2.55);
  makeSign(SIGN.STOP, 'oct', 0.92, 0.92, 2.55);
  makeSign(SIGN.CURVE_R, 'tri', 1.02, 0.96, 2.60);
  makeSign(SIGN.CURVE_L, 'tri', 1.02, 0.96, 2.60);
  makeSign(SIGN.HAIRPINS, 'tri', 1.02, 0.96, 2.60);
  makeSign(SIGN.PED_WARN, 'tri', 1.02, 0.96, 2.60);
  makeSign(SIGN.PED_BLUE, 'sq', 0.86, 0.86, 2.55);
  makeSign(SIGN.ONEWAY, 'wide', 1.05, 0.42, 2.50);
  makeSign(SIGN.YIELD, 'triDown', 1.02, 0.96, 2.60);
  makeSign(SIGN.CHEVRON, 'wide', 1.85, 0.60, 1.65, true);
  makeSign(SIGN.TOWN_ERICE, 'wide', 1.80, 0.80, 2.65, true);
  makeSign(SIGN.TOWN_TRAPANI, 'wide', 1.70, 0.72, 2.65, true);
  makeSign(SIGN.DIR_ERICE, 'wide', 1.80, 0.84, 2.85, true);
  makeSign(SIGN.DIR_CENTRO, 'wide', 2.05, 0.98, 3.05, true);
  makeSign(SIGN.DIR_PORTO, 'wide', 2.05, 0.98, 3.05, true);
  makeSign(SIGN.DIR_FUNIVIA, 'wide', 2.05, 0.98, 3.05, true);
  makeSign(SIGN.DIR_ERICE_VETTA, 'wide', 2.05, 0.98, 3.05, true);
  makeSign(SIGN.DIR_SALINE, 'wide', 2.05, 0.98, 3.05, true);

  // Semafori italiani a bandiera (palo + braccio a sbalzo -X sulla carreggiata + lanterna alta + ripetitore basso).
  const makeTrafficLight = (kind: typeof SIGN.TL_GREEN | typeof SIGN.TL_RED) => {
    const parts: THREE.BufferGeometry[] = [];
    // Palo verticale in acciaio zincato + braccio a sbalzo verso -X (sopra la corsia del conducente)
    parts.push(mapToSteelUV(new THREE.CylinderGeometry(0.075, 0.105, 5.1, 6).translate(0, 2.55, 0).toNonIndexed()));
    parts.push(mapToSteelUV(new THREE.BoxGeometry(2.35, 0.12, 0.12).translate(-1.12, 5.02, 0).toNonIndexed()));
    // Scatole lanterna (alta sul braccio + ripetitore sul palo) + visiere parasole
    const addLanternBox = (cx: number, cy: number, cz: number, bw: number, bh: number, bd: number) => {
      parts.push(mapToCellUV(new THREE.BoxGeometry(bw, bh, bd).translate(cx, cy, cz).toNonIndexed(), SIGN.TL_HOUSING));
      // Faccia frontale (+Z) con le 3 lenti
      const { u0, u1, v0, v1 } = cellUV(kind);
      const x0 = cx - bw * 0.48, x1 = cx + bw * 0.48, y0 = cy - bh * 0.48, y1 = cy + bh * 0.48, zf = cz + bd * 0.5 + 0.01;
      const face = new THREE.BufferGeometry();
      face.setAttribute('position', new THREE.Float32BufferAttribute([
        x0, y0, zf, x1, y0, zf, x1, y1, zf,
        x0, y0, zf, x1, y1, zf, x0, y1, zf,
      ], 3));
      face.setAttribute('uv', new THREE.Float32BufferAttribute([
        u0, v0, u1, v0, u1, v1,
        u0, v0, u1, v1, u0, v1,
      ], 2));
      face.computeVertexNormals();
      parts.push(face);
      // 3 visiere orizzontali sopra le lenti
      for (const fy of [0.30, 0.02, -0.26]) {
        parts.push(mapToCellUV(new THREE.BoxGeometry(bw * 0.86, 0.03, 0.16).translate(cx, cy + bh * fy + bh * 0.12, zf + 0.08).toNonIndexed(), SIGN.TL_HOUSING));
      }
    };
    addLanternBox(-1.95, 4.62, 0.04, 0.36, 1.02, 0.26);
    addLanternBox(-0.18, 2.75, 0.08, 0.28, 0.82, 0.22);
    const merged = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    map.set(kind, merged);
  };
  makeTrafficLight(SIGN.TL_GREEN);
  makeTrafficLight(SIGN.TL_RED);

  return map;
}

/** Genera i guardrail metallici W-beam sui tratti esposti a valle delle strade provinciali/regionali in salita (+0 draw call). */
export function buildGuardrails(
  spans: GuardSpan[],
  terrainH: (x: number, z: number) => number,
  onDrive: (x: number, z: number) => boolean,
): { pos: Float32Array; col: Float32Array } {
  const pos: number[] = [], col: number[] = [];
  const C_FACE = new THREE.Color('#b6bec4').toArray();
  const C_TOP = new THREE.Color('#d2d8de').toArray();
  const C_BACK = new THREE.Color('#7c848b').toArray();
  const C_POST = new THREE.Color('#5a6268').toArray();
  const C_REF_W = new THREE.Color('#f4eedb').toArray();
  const C_REF_R = new THREE.Color('#e03b28').toArray();

  const quad = (a: number[], b: number[], c: number[], d: number[], rgb: number[]) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let i = 0; i < 6; i++) col.push(rgb[0], rgb[1], rgb[2]);
  };

  for (const sp of spans) {
    const { pts, ns, side, hw, sideW } = sp;
    const offRail = hw + sideW - 0.36;
    const offOut = hw + sideW + 6.0;
    let distAcc = 0, refAcc = 0;

    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], na = ns[i], nb = ns[i + 1];
      const mx = (a[0] + b[0]) * 0.5, mz = (a[1] + b[1]) * 0.5, my = (a[2] + b[2]) * 0.5;
      const nmx = (na[0] + nb[0]) * 0.5, nmz = (na[1] + nb[1]) * 0.5, nml = Math.hypot(nmx, nmz) || 1;
      const ox = (nmx / nml) * side, oz = (nmz / nml) * side;

      // Metti il guardrail solo sul lato a valle (dove il pendio scende sotto la strada) e mai sopra altre carreggiate.
      const hOut = terrainH(mx + ox * offOut, mz + oz * offOut);
      if (hOut > my - 0.85) continue;
      const ax = a[0] + na[0] * side * offRail, az = a[1] + na[1] * side * offRail, ay = a[2] + 0.01;
      const bx = b[0] + nb[0] * side * offRail, bz = b[1] + nb[1] * side * offRail, by = b[2] + 0.01;
      if (onDrive(mx + ox * offRail, mz + oz * offRail) || onDrive(ax, az) || onDrive(bx, bz)) continue;
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 0.5) continue;

      // Spessore lama 9 cm verso l'esterno (in = verso strada, out = verso valle).
      const T = 0.09, Y0 = 0.45, Y1 = 0.76, YT = 0.79;
      const aInX = ax - na[0] * side * T * 0.5, aInZ = az - na[1] * side * T * 0.5;
      const bInX = bx - nb[0] * side * T * 0.5, bInZ = bz - nb[1] * side * T * 0.5;
      const aOutX = ax + na[0] * side * T * 0.5, aOutZ = az + na[1] * side * T * 0.5;
      const bOutX = bx + nb[0] * side * T * 0.5, bOutZ = bz + nb[1] * side * T * 0.5;

      // Faccia verso strada, cresta superiore, faccia verso valle
      quad([aInX, ay + Y0, aInZ], [bInX, by + Y0, bInZ], [bInX, by + Y1, bInZ], [aInX, ay + Y1, aInZ], C_FACE);
      quad([aInX, ay + Y1, aInZ], [bInX, by + Y1, bInZ], [bOutX, by + YT, bOutZ], [aOutX, ay + YT, aOutZ], C_TOP);
      quad([bOutX, by + Y0, bOutZ], [aOutX, ay + Y0, aOutZ], [aOutX, ay + Y1, aOutZ], [bOutX, by + Y1, bOutZ], C_BACK);

      // Paletti verticali ogni ~4 m lungo il tratto
      const tx = (bx - ax) / segLen, tz = (bz - az) / segLen;
      const nx = ox, nz = oz;
      for (let d = (4 - (distAcc % 4)) % 4; d < segLen; d += 4) {
        const f = d / segLen;
        const px = ax + (bx - ax) * f + nx * 0.02, pz = az + (bz - az) * f + nz * 0.02, py = ay + (by - ay) * f;
        const pw = 0.045;
        quad(
          [px - tx * pw, py - 0.06, pz - tz * pw],
          [px + tx * pw, py - 0.06, pz + tz * pw],
          [px + tx * pw, py + Y1, pz + tz * pw],
          [px - tx * pw, py + Y1, pz - tz * pw],
          C_POST,
        );
        quad(
          [px - nx * pw, py - 0.06, pz - nz * pw],
          [px + nx * pw, py - 0.06, pz + nz * pw],
          [px + nx * pw, py + Y1, pz + nz * pw],
          [px - nx * pw, py + Y1, pz - nz * pw],
          C_POST,
        );
      }

      // Catadiottri rifrangenti ogni ~12 m (rossi nelle curve più strette, bianchi nei tratti dritti)
      const turn = Math.abs(na[0] * nb[1] - na[1] * nb[0]);
      const refCol = turn > 0.16 ? C_REF_R : C_REF_W;
      for (let d = (12 - (refAcc % 12)) % 12; d < segLen; d += 12) {
        const f = d / segLen;
        const rx = aInX + (bInX - aInX) * f - nx * 0.015, rz = aInZ + (bInZ - aInZ) * f - nz * 0.015, ry = ay + (by - ay) * f;
        const rw = 0.12;
        quad(
          [rx - tx * rw, ry + 0.55, rz - tz * rw],
          [rx + tx * rw, ry + 0.55, rz + tz * rw],
          [rx + tx * rw, ry + 0.67, rz + tz * rw],
          [rx - tx * rw, ry + 0.67, rz - tz * rw],
          refCol,
        );
      }

      distAcc += segLen;
      refAcc += segLen;
    }
  }
  return { pos: Float32Array.from(pos), col: Float32Array.from(col) };
}

/** Seleziona e posiziona i cartelli italiani e i semafori su Trapani, SP31 ed Erice (deterministico, mai sull'asfalto né sopra i lampioni). */
export function placeItalianSigns(
  roads: { name: string; w: number; pts: [number, number, number][]; oneway?: 1; alley?: 1 }[],
  hill: boolean[],
  bare: (id: number) => boolean,
  lamps: number[][],
  level: (x: number, z: number) => number,
  onDrive: (x: number, z: number) => boolean,
  signals: [number, number][] = [],
): SignPlacement[] {
  const out: SignPlacement[] = [];
  // Griglia di prossimità per garantire spaziatura pulita tra cartelli (>= 18 m) e dai lampioni (>= 3.5 m).
  const G = 20;
  const occ = new Map<number, [number, number][]>();
  const lampGrid = new Map<number, [number, number][]>();
  const key = (x: number, z: number) => (Math.floor(x / G) + 4096) * 8192 + Math.floor(z / G) + 4096;
  for (const l of lamps) {
    const k = key(l[0], l[1]);
    (lampGrid.get(k) ?? lampGrid.set(k, []).get(k)!).push([l[0], l[1]]);
  }

  const free = (x: number, z: number, minDist = 18, lampMin = 3.5) => {
    const gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const k = (gx + dx + 4096) * 8192 + gz + dz + 4096;
      const list = occ.get(k);
      if (list) for (const [ox, oz] of list) if ((ox - x) ** 2 + (oz - z) ** 2 < minDist * minDist) return false;
      const ll = lampGrid.get(k);
      if (ll) for (const [lx, lz] of ll) if ((lx - x) ** 2 + (lz - z) ** 2 < lampMin * lampMin) return false;
    }
    for (const [dx, dz] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) if (onDrive(x + dx, z + dz)) return false;
    return true;
  };

  const add = (x: number, z: number, yaw: number, kind: SignKind, minDist = 18, lampMin = 3.5) => {
    if (!free(x, z, minDist, lampMin)) return false;
    const k = key(x, z);
    (occ.get(k) ?? occ.set(k, []).get(k)!).push([x, z]);
    out.push({ x, z, yaw, y: level(x, z), kind });
    return true;
  };

  // 0) Semafori reali da OSM (`highway=traffic_signals`) + principali incroci di Via Fardella:
  //    piazzati PRIMA degli altri cartelli così hanno priorità agli angoli degli incroci principali.
  const sigPts: [number, number][] = [...signals];
  // Aggiunge incroci chiave su Via Fardella se non già coperti da un nodo OSM entro 30 m (es. P.zza V. Emanuele)
  for (const extra of [[-558, 50], [-25, -30], [669, -135]] as [number, number][]) {
    if (!sigPts.some(([x, z]) => Math.hypot(x - extra[0], z - extra[1]) < 35)) sigPts.push(extra);
  }
  for (const [sx, sz] of sigPts) {
    let placedHere = 0;
    for (let id = 0; id < roads.length && placedHere < 4; id++) {
      const r = roads[id];
      if (r.w < 7 || bare(id) || r.pts.length < 2) continue; // anche in salita (ticket 68): y da level()
      const hw = r.w / 2;
      const offTL = hw + 0.78;
      for (let i = 0; i + 1 < r.pts.length && placedHere < 4; i++) {
        const a = r.pts[i], b = r.pts[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
        if (l < 10) continue;
        // Proietta il semaforo sul segmento
        const ux = dx / l, uz = dz / l;
        const proj = (sx - a[0]) * ux + (sz - a[1]) * uz;
        if (proj < -12 || proj > l + 12) continue;
        const perp = Math.abs((sx - a[0]) * uz - (sz - a[1]) * ux);
        if (perp > hw + 10) continue;
        // Direzioni di marcia su questa strada
        const dirs = r.oneway ? [1] : [1, -1];
        for (const dir of dirs) {
          const fx = ux * dir, fz = uz * dir;
          const rx = -fz, rz = fx;
          // Posizione sul marciapiede destro, ~8 m prima del centro incrocio
          const pDist = Math.max(2, Math.min(l - 2, proj - dir * 8.5));
          const px = a[0] + ux * pDist + rx * offTL;
          const pz = a[1] + uz * pDist + rz * offTL;
          if (Math.hypot(px - sx, pz - sz) > 22) continue;
          const kind = Math.abs(fx) >= Math.abs(fz) ? SIGN.TL_GREEN : SIGN.TL_RED;
          if (add(px, pz, Math.atan2(-fx, -fz), kind, 9.5, 1.8)) placedHere++;
        }
      }
    }
  }

  // Mappa incroci (nodi con >= 3 strade) per attraversamenti pedonali e STOP/Dare precedenza.
  const nodeDeg = new Map<string, { n: number; maxW: number }>();
  const nk = (p: [number, number, number]) => `${Math.round(p[0])},${Math.round(p[1])}`;
  for (const r of roads) for (const p of r.pts) {
    const u = nodeDeg.get(nk(p)) ?? { n: 0, maxW: 0 };
    u.n++; u.maxW = Math.max(u.maxW, r.w);
    nodeDeg.set(nk(p), u);
  }

  // 1) SP31 / strade provinciali in salita: rilevamento curve su corda di ~22 m (le linee di roadnet sono smussate)
  //    per piazzare delineatori tornanti (>>>) sull'arco esterno, triangoli di pericolo curva e cartelli ERICE.
  let placedEriceDir = false, placedEriceTown = false, placedTrapaniTown = false;
  let nDirCentro = 0, nDirPorto = 0, nDirFunivia = 0, nDirEriceVetta = 0, nDirSaline = 0;

  roads.forEach((r, id) => {
    const pts = r.pts;
    if (pts.length < 2) return;
    const isHill = !!hill[id], isBare = bare(id);
    const hw = r.w / 2;
    const offset = hw + (isBare ? 1.15 : 0.72);

    if (isBare && isHill && pts.length >= 3) {
      // Ascissa curvilinea lungo la strada
      const s = [0];
      for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const stepAt = (idx: number, delta: number) => {
        const target = s[idx] + delta;
        let j = idx;
        if (delta > 0) while (j + 1 < pts.length && s[j] < target) j++;
        else while (j > 0 && s[j] > target) j--;
        return j;
      };
      let sPeriodic = 0;
      for (let i = 1; i + 1 < pts.length; i++) {
        const b = pts[i];
        const ia = stepAt(i, -22), ic = stepAt(i, 22);
        const a = pts[ia], c = pts[ic];
        const dx1 = b[0] - a[0], dz1 = b[1] - a[1], l1 = Math.hypot(dx1, dz1) || 1;
        const dx2 = c[0] - b[0], dz2 = c[1] - b[1], l2 = Math.hypot(dx2, dz2) || 1;
        const ux1 = dx1 / l1, uz1 = dz1 / l1, ux2 = dx2 / l2, uz2 = dz2 / l2;
        const segL = s[i] - s[i - 1];
        sPeriodic += segL;

        // Direzione in salita lungo questo punto (verso quote crescenti)
        const uphill = c[2] >= a[2] ? 1 : -1;
        const tx = ((ux1 + ux2) * 0.5) * uphill, tz = ((uz1 + uz2) * 0.5) * uphill, tl = Math.hypot(tx, tz) || 1;
        const fx = tx / tl, fz = tz / tl; // vettore unitario salendo
        const rx = -fz, rz = fx; // destra salendo

        // All'attacco della SP31 (lato destro salendo): cartello blu ERICE SP31
        if (!placedEriceDir && b[2] > 28 && b[2] < 120 && b[0] > 2500 && b[0] < 3100) {
          if (add(b[0] + rx * offset, b[1] + rz * offset, Math.atan2(-fx, -fz), SIGN.DIR_ERICE, 14)) placedEriceDir = true;
        }
        // Ingresso borgo di Erice (Porta Trapani, quota > 660 m)
        if (!placedEriceTown && b[2] > 660 && b[0] > 4800) {
          if (add(b[0] + rx * offset, b[1] + rz * offset, Math.atan2(-fx, -fz), SIGN.TOWN_ERICE, 14)) placedEriceTown = true;
        }

        // Misura svolta reale sulla corda di ±22 m
        const dot = Math.max(-1, Math.min(1, ux1 * ux2 + uz1 * uz2));
        const ang = Math.acos(dot);
        const cross = ux1 * uz2 - uz1 * ux2;

        if (ang > 0.55) {
          // Esterno della curva: opposto al centro di curvatura
          const ex = (cross > 0 ? uz1 + uz2 : -(uz1 + uz2));
          const ez = (cross > 0 ? -(ux1 + ux2) : ux1 + ux2);
          const el = Math.hypot(ex, ez) || 1;
          const nx = ex / el, nz = ez / el;
          // Delineatore >>> rivolto verso chi sale (e uno più avanti verso chi scende sui tornanti stretti)
          add(b[0] + nx * (hw + 1.25), b[1] + nz * (hw + 1.25), Math.atan2(-fx, -fz), SIGN.CHEVRON, 12);

          // Preavviso di curva pericolosa ~35 m prima salendo, sul lato destro
          const iPre = stepAt(i, -36 * uphill);
          if (iPre !== i && iPre > 0 && iPre + 1 < pts.length) {
            const p0 = pts[iPre], p1 = pts[Math.min(pts.length - 1, iPre + uphill)];
            const pdx = p1[0] - p0[0], pdz = p1[1] - p0[1], pl = Math.hypot(pdx, pdz) || 1;
            const pux = pdx / pl, puz = pdz / pl;
            const prx = -puz, prz = pux;
            const turnUp = cross * uphill;
            const kind = ang > 1.15 ? SIGN.HAIRPINS : turnUp > 0 ? SIGN.CURVE_R : SIGN.CURVE_L;
            add(p0[0] + prx * offset, p0[1] + prz * offset, Math.atan2(-pux, -puz), kind, 24);
          }
        } else if (sPeriodic > 130) {
          sPeriodic = 0;
          // Alterna lato salita e lato discesa (doppio senso!)
          const dir = (i % 2 === 0) ? 1 : -1;
          const sx = fx * dir, sz = fz * dir;
          add(b[0] - sz * offset, b[1] + sx * offset, Math.atan2(-sx, -sz), (id + i) % 2 === 0 ? SIGN.LIMIT50 : SIGN.HAIRPINS, 36);
        }
      }
      return;
    }

    // 2) Strade urbane (Trapani, Casa Santa, Erice borgo): segnali su entrambi i sensi di marcia sulle vie a doppio senso
    if (r.w < 6 || r.alley) return; // nei vicoli niente marciapiede dove piantare i pali
    let run = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 8) continue;
      const ux = dx / l, uz = dz / l;
      const rx = -uz, rz = ux; // destra andando a -> b
      const mx = (a[0] + b[0]) * 0.5, mz = (a[1] + b[1]) * 0.5;
      const isCentro = mx < -1000, isErice = mx > 4200;

      // Incrocio in fondo al segmento (senso a -> b) e all'inizio (senso b -> a se doppio senso)
      const degB = nodeDeg.get(nk(b));
      if (degB && degB.n >= 3 && l > 14) {
        const back = Math.min(10, l * 0.35);
        const sx = b[0] - ux * back + rx * offset, sz = b[1] - uz * back + rz * offset;
        const yaw = Math.atan2(-ux, -uz);
        if (r.w >= 9 && !isErice) add(sx, sz, yaw, SIGN.PED_BLUE, 22);
        else if (degB.maxW >= r.w + 2) add(sx, sz, yaw, ((id + i) % 3 === 0) ? SIGN.YIELD : SIGN.STOP, 20);
      }
      if (!r.oneway) {
        const degA = nodeDeg.get(nk(a));
        if (degA && degA.n >= 3 && l > 14) {
          const back = Math.min(10, l * 0.35);
          const sx = a[0] + ux * back - rx * offset, sz = a[1] + uz * back - rz * offset;
          const yaw = Math.atan2(ux, uz);
          if (r.w >= 9 && !isErice) add(sx, sz, yaw, SIGN.PED_BLUE, 22);
          else if (degA.maxW >= r.w + 2) add(sx, sz, yaw, ((id + i) % 3 === 0) ? SIGN.YIELD : SIGN.STOP, 20);
        }
      }

      // Cartello TRAPANI su Via Fardella vicino al centro + cartelli direzionali locali per orientamento ad alta velocità
      const isFardella = r.name.includes('Fardella') && r.w >= 9;
      const isManzoni = r.name.includes('Manzoni') && r.w >= 9;
      const isLungomare = /Dante Alighieri|Regina Elena|Ammiraglio Staiti/i.test(r.name);
      if (!placedTrapaniTown && isFardella && mx > 250 && mx < 600) {
        const dir = ux >= 0 ? 1 : -1;
        const fx = ux * dir, fz = uz * dir;
        if (add(mx - fz * offset, mz + fx * offset, Math.atan2(-fx, -fz), SIGN.TOWN_TRAPANI, 18)) placedTrapaniTown = true;
      }
      // Direzione ERICE VETTA (est su Via Fardella vicino alla partenza e su Via Manzoni verso la SP31)
      if (nDirEriceVetta < 3 && ((isFardella && mx > 20 && mx < 130) || (isManzoni && mx > 1850 && mx < 2250))) {
        const dir = ux >= 0 ? 1 : -1;
        if (!r.oneway || dir > 0) {
          const fx = ux * dir, fz = uz * dir;
          if (add(mx - fz * offset, mz + fx * offset, Math.atan2(-fx, -fz), SIGN.DIR_ERICE_VETTA, 22, 2.2)) nDirEriceVetta++;
        }
      }
      // Direzione FUNIVIA ERICE (est su Via Fardella e Via Manzoni)
      if (nDirFunivia < 3 && ((isFardella && mx > 260 && mx < 560) || (isManzoni && mx > 1650 && mx < 2050))) {
        const dir = ux >= 0 ? 1 : -1;
        if (!r.oneway || dir > 0) {
          const fx = ux * dir, fz = uz * dir;
          if (add(mx - fz * offset, mz + fx * offset, Math.atan2(-fx, -fz), SIGN.DIR_FUNIVIA, 22, 2.2)) nDirFunivia++;
        }
      }
      // Direzione CENTRO STORICO (ovest su Via Fardella e sud-ovest sul Lungomare)
      if (nDirCentro < 3 && ((isFardella && mx > -520 && mx < 80) || (isLungomare && mx > -1080 && mx < -820))) {
        const dir = ux <= 0 ? 1 : -1;
        if (!r.oneway || dir > 0) {
          const fx = ux * dir, fz = uz * dir;
          if (add(mx - fz * offset, mz + fx * offset, Math.atan2(-fx, -fz), SIGN.DIR_CENTRO, 22, 2.2)) nDirCentro++;
        }
      }
      // Direzione PORTO / IMBARCO EGADI (ovest su Via Fardella e verso Via Ammiraglio Staiti)
      if (nDirPorto < 3 && ((isFardella && mx > -640 && mx < -140) || (r.name.includes('Ammiraglio Staiti') && mx > -1340 && mx < -780))) {
        const dir = ux <= 0 ? 1 : -1;
        if (!r.oneway || dir > 0) {
          const fx = ux * dir, fz = uz * dir;
          if (add(mx - fz * offset, mz + fx * offset, Math.atan2(-fx, -fz), SIGN.DIR_PORTO, 22, 2.2)) nDirPorto++;
        }
      }
      // Direzione SALINE DI TRAPANI (lungo Via Ammiraglio Staiti verso est/sud e viali sud)
      if (nDirSaline < 2 && r.name.includes('Ammiraglio Staiti') && mx > -1280 && mx < -750) {
        const dir = ux >= 0 ? 1 : -1;
        if (!r.oneway || dir > 0) {
          const fx = ux * dir, fz = uz * dir;
          if (add(mx - fz * offset, mz + fx * offset, Math.atan2(-fx, -fz), SIGN.DIR_SALINE, 22, 2.2)) nDirSaline++;
        }
      }

      // Segnali periodici lungo i viali (su entrambi i lati se doppio senso): limite 50/30, attraversamento, senso unico
      run += l;
      if (run > (r.w >= 9 ? 55 : 95)) {
        run = 0;
        const dirs = r.oneway ? [1] : [1, -1];
        for (const dir of dirs) {
          const fx = ux * dir, fz = uz * dir;
          const px = mx - fz * offset + fx * (dir > 0 ? 3 : -3);
          const pz = mz + fx * offset + fz * (dir > 0 ? 3 : -3);
          const yaw = Math.atan2(-fx, -fz);
          const h = (id * 17 + i * 7 + (dir > 0 ? 0 : 3)) % 5;
          const kind: SignKind = isErice || isCentro
            ? (r.oneway && h % 2 === 0 ? SIGN.ONEWAY : SIGN.LIMIT30)
            : r.oneway && h === 0
              ? SIGN.ONEWAY
              : h === 1
                ? SIGN.PED_BLUE
                : h === 2
                  ? SIGN.PED_WARN
                  : SIGN.LIMIT50;
          add(px, pz, yaw, kind, 24);
        }
        if (r.oneway && (id + i) % 4 === 0) {
          add(mx - rx * offset, mz - rz * offset, Math.atan2(ux, uz), SIGN.NO_ENTRY, 24);
        }
      }
    }
  });

  return out;
}

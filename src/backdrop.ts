// Fondali lontani (ticket 20 — Costa e lontano):
// - Mare Mediterraneo lontano (fino a 55 km) così dal Belvedere di Erice non c'è mai un taglio bianco oltre camera.far;
// - Le 3 isole Egadi (Favignana a farfalla con Monte Santa Caterina, Levanzo calcarea, Marettimo montuosa) unite in 1 mesh;
// - HLOD della costa di Trapani (falce, porto, skyline quartieri) + Saline di Trapani e Paceco con le vasche colorate
//   (rosa salmone, ocra, azzurro salmastro, sale bianco, mulini) visibile scendendo/salendo su Erice e SP31;
// - Rilievo vero di Monte Erice (da terrain.ts).
// Tutto è scalato attorno alla camera (k < 1) a ogni frame per restare dentro camera.far (2,5 km) con parallasse esatta,
// e usa hazeColor dinamico di sky.ts così segue Pomeriggio, Tramonto e Sera bagnata. Draw call: 3 in città (-1), 4 su Erice (+0).
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  vertexColor, positionLocal, cameraPosition, distance, smoothstep, mix, color, float, vec2, vec3,
  time, mx_noise_vec3, normalize, transformNormalToView, step,
} from 'three/tsl';
import { hazeColor } from './sky';

type Pt = [number, number];
export type BackdropCity = {
  land?: Pt[][];
  buildings?: { h: number; pts: Pt[] }[];
};

type Island = {
  x: number; z: number; rx: number; rz: number; rot: number; h: number; steep: number;
  bumps: [number, number, number, number, number][]; // [dx, dz, rx, rz, h] nel riferimento locale dell'isola
};

// Coordinate di gioco (m, x est, z = -nord) coerenti con scripts/fetch-osm.mjs (ORIGIN = 38.0193 N, 12.5250 E).
const EGADI: Island[] = [
  // Favignana: la "farfalla" — due ali basse est/ovest tagliate al centro dalla dorsale di Monte Santa Caterina (314 m).
  {
    x: -17100, z: 9900, rx: 4700, rz: 1900, rot: -0.18, h: 68, steep: 1.4,
    bumps: [
      [0, 0, 1250, 2100, 314],        // dorsale centrale di Monte Santa Caterina
      [-2600, -150, 1750, 1300, 58],  // ala ovest (Bosco / Punta Sottile)
      [2500, 220, 1850, 1350, 52],    // ala est (Punta Lunga / Cala Rossa)
      [-650, -600, 900, 900, 215],    // spalla nord del monte
    ],
  },
  // Levanzo: profilo compatto allungato N-S con pareti calcaree ripide (Pizzo Monaco 278 m).
  {
    x: -16200, z: 3260, rx: 1550, rz: 2550, rot: 0.12, h: 278, steep: 1.25,
    bumps: [
      [150, -700, 1100, 1200, 235],
      [-200, 950, 950, 1050, 165],
    ],
  },
  // Marettimo: sagoma alta e frastagliata all'orizzonte (Monte Falcone 686 m + Pizzo Telegrafo).
  {
    x: -40800, z: 5490, rx: 2650, rz: 3900, rot: -0.22, h: 686, steep: 1.15,
    bumps: [
      [350, -1350, 1500, 1600, 540],  // Pizzo Telegrafo
      [-450, 1250, 1450, 1550, 490],  // Monte Lissandro
    ],
  },
];

export function createBackdrop(scene: THREE.Scene, extra: THREE.Mesh | null = null, cityData?: BackdropCity) {
  type Entry = { m: THREE.Mesh; x: number; z: number; r: number; scaleCap: number; onlyHigh?: boolean };
  const entries: Entry[] = [];

  // 1) Mare Mediterraneo lontano (disco da 55 km): elimina il taglio bianco oltre camera.far dal Belvedere di Erice.
  const farSeaGeo = new THREE.CircleGeometry(55000, 48).rotateX(-Math.PI / 2).translate(0, -0.85, 0);
  const farSeaMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.14, metalness: 0.04, fog: false });
  farSeaMat.depthTest = farSeaMat.depthWrite = false;
  const seaDist = distance(positionLocal, cameraPosition);
  const coastDist = distance(positionLocal.xz, vec2(-400, 100));
  const shallow = float(1).sub(smoothstep(2200, 7500, coastDist));
  const farWave = mx_noise_vec3(vec3(positionLocal.x.mul(0.0045).add(time.mul(0.08)), positionLocal.z.mul(0.0055), time.mul(0.05)));
  farSeaMat.normalNode = transformNormalToView(normalize(vec3(farWave.x.mul(0.045), 1, farWave.y.mul(0.045))));
  const farSeaCol = mix(color('#0e3c58'), color('#1b6578'), shallow);
  farSeaMat.colorNode = mix(farSeaCol, hazeColor, smoothstep(2500, 46000, seaDist).mul(0.84));
  const farSea = new THREE.Mesh(farSeaGeo, farSeaMat);
  farSea.matrixAutoUpdate = false;
  farSea.renderOrder = -5;
  farSea.frustumCulled = false;
  farSea.name = 'lontano-mare';
  scene.add(farSea);
  entries.push({ m: farSea, x: 0, z: 0, r: 55000, scaleCap: 2260 });

  // 2) Isole Egadi unite in 1 sola mesh (-2 draw call rispetto ai 3 coni separati) con foschia dinamica verso hazeColor.
  const egadiGeo = mergeGeometries(EGADI.map(islandGeometry))!;
  egadiGeo.computeBoundingSphere();
  const egadiMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, fog: false, flatShading: true });
  egadiMat.depthTest = egadiMat.depthWrite = false;
  egadiMat.colorNode = mix(vertexColor(), hazeColor, smoothstep(7000, 52000, distance(positionLocal, cameraPosition)).mul(0.68));
  const egadi = new THREE.Mesh(egadiGeo, egadiMat);
  egadi.matrixAutoUpdate = false;
  egadi.renderOrder = -4;
  egadi.frustumCulled = false;
  egadi.name = 'lontano-egadi';
  scene.add(egadi);
  entries.push({
    m: egadi,
    x: egadiGeo.boundingSphere!.center.x,
    z: egadiGeo.boundingSphere!.center.z,
    r: egadiGeo.boundingSphere!.radius,
    scaleCap: 2220,
  });

  // 3) HLOD Costa di Trapani + Saline di Trapani colorate + Skyline quartieri (attivo salendo su SP31 / Erice).
  const coastGeo = buildCoastAndSalineHLOD(cityData);
  if (coastGeo) {
    coastGeo.computeBoundingSphere();
    const coastMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02, fog: false, flatShading: true });
    coastMat.depthTest = coastMat.depthWrite = false;
    const cDist = distance(positionLocal, cameraPosition);
    // Vasche delle saline (z > 1000, x < 1000, basse): satinatura equilibrata (0.65) per mantenere netti i riquadri rosa/turchesi anche controsole.
    const inSaline = step(1000, positionLocal.z).mul(step(positionLocal.x, 1000)).mul(step(positionLocal.y, 1.4));
    coastMat.roughnessNode = mix(float(0.92), float(0.65), inSaline);
    coastMat.colorNode = mix(vertexColor(), hazeColor, smoothstep(5000, 26000, cDist).mul(0.38));
    // blocchi dello skyline (sopra 1 m) entro 500 m: lì ci sono i palazzi veri, e senza profondità spuntavano nel cielo
    // fra un palazzo e l'altro (da x > 1700 a terra, ticket 35). La distanza vera è da positionLocal: la scala ha centro
    // nella camera.
    coastMat.opacityNode = float(1).sub(step(1, positionLocal.y).mul(step(cDist, 500)));
    coastMat.alphaTest = 0.5;
    const coast = new THREE.Mesh(coastGeo, coastMat);
    coast.matrixAutoUpdate = false;
    coast.renderOrder = -3;
    coast.frustumCulled = false;
    coast.visible = false;
    coast.name = 'lontano-costa';
    scene.add(coast);
    entries.push({
      m: coast,
      x: coastGeo.boundingSphere!.center.x,
      z: coastGeo.boundingSphere!.center.z,
      r: coastGeo.boundingSphere!.radius,
      scaleCap: 2180,
      onlyHigh: true,
    });
  }

  // 4) Monte Erice vero (mesh da terrain.ts, renderOrder -1.0 sopra la costa lontana).
  if (extra) {
    extra.geometry.computeBoundingSphere();
    const { center, radius } = extra.geometry.boundingSphere!;
    extra.matrixAutoUpdate = false; extra.renderOrder = -2; extra.frustumCulled = false;
    (extra.material as THREE.Material).depthTest = (extra.material as THREE.Material).depthWrite = false;
    extra.name = 'lontano-saline';
    scene.add(extra);
    entries.push({ m: extra, x: center.x, z: center.z, r: radius, scaleCap: 2140 });
  }

  const s = new THREE.Matrix4(), t = new THREE.Vector3();
  return {
    /** Ogni frame, con la posizione della camera. */
    update(cam: THREE.Vector3) {
      const high = cam.y > 42 || cam.x > 1700;
      for (const e of entries) {
        if (e.onlyHigh) {
          e.m.visible = high;
          if (!high) continue;
        }
        const d = Math.hypot(e.x - cam.x, e.z - cam.z) + e.r;
        const k = Math.min(1, e.scaleCap / Math.max(1, d));
        // p' = cam + k (p - cam)
        t.copy(cam).multiplyScalar(1 - k);
        e.m.matrix.copy(s.makeScale(k, k, k)).setPosition(t);
        e.m.matrixWorldNeedsUpdate = true;
      }
    },
  };
}

/** Sagoma scolpita di una delle isole Egadi (non indicizzata per merge in 1 draw call). */
function islandGeometry(isl: Island): THREE.BufferGeometry {
  const RINGS = 26, SECT = 64;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const cs = Math.cos(isl.rot), sn = Math.sin(isl.rot);
  const scrub = new THREE.Color('#4f5e3e'), rock = new THREE.Color('#8e8978'), cliff = new THREE.Color('#b5aa93'), c = new THREE.Color();

  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < SECT; j++) {
    const a = (j / SECT) * Math.PI * 2, f = i / RINGS;
    // Bordo leggermente frastagliato (baie e promontori)
    const coastMod = 1 + 0.08 * Math.sin(a * 3 + 0.7) + 0.05 * Math.cos(a * 7 - 0.4);
    const lx = Math.cos(a) * isl.rx * f * coastMod;
    const lz = Math.sin(a) * isl.rz * f * coastMod;
    const px = isl.x + lx * cs - lz * sn;
    const pz = isl.z + lx * sn + lz * cs;

    let y = isl.h * Math.pow(Math.max(0, 1 - f), isl.steep);
    for (const [bx, bz, brx, brz, bh] of isl.bumps) {
      const q = ((lx - bx) / brx) ** 2 + ((lz - bz) / brz) ** 2;
      y = Math.max(y, bh * Math.exp(-q * 1.45));
    }
    const ridge = 1 + 0.09 * Math.sin(a * 5 + f * 8) + 0.05 * Math.cos(a * 11 - f * 14);
    y = f >= 0.99 ? -18 : y * ridge * (1 - Math.pow(f, 5));

    pos.push(px, y, pz);
    const peak = Math.max(isl.h, ...isl.bumps.map((b) => b[4]));
    c.copy(scrub).lerp(rock, Math.min(1, Math.max(0, y) / (peak * 0.65)));
    if (y > peak * 0.55) c.lerp(cliff, Math.min(0.65, (y / peak - 0.55) * 1.4));
    col.push(c.r, c.g, c.b);
    if (i < RINGS) {
      const a0 = i * SECT + j, a1 = i * SECT + ((j + 1) % SECT), b0 = a0 + SECT, b1 = a1 + SECT;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const out = g.toNonIndexed();
  g.dispose();
  out.computeVertexNormals();
  return out;
}

/** HLOD unico (1 draw call) visto da Erice: falce di Trapani, pianura verso sud, Saline colorate con mulini e skyline città. */
function buildCoastAndSalineHLOD(cityData?: BackdropCity): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const ni = g.index ? g.toNonIndexed() : g;
    if (ni !== g) g.dispose();
    const col = new THREE.Color(hex), n = ni.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
    ni.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    ni.deleteAttribute('uv');
    ni.computeVertexNormals();
    return ni;
  };

  // a) Penisola a falce di Trapani dai poligoni veri OSM (o sagoma fallback se cityData manca)
  const polys = cityData?.land ?? [[
    [-2500, -40], [-1900, -280], [-800, -350], [1800, -700], [1900, 1200],
    [-800, 1050], [-1700, 480], [-2450, 90],
  ]];
  for (const pts of polys) {
    if (pts.length < 3) continue;
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2);
    parts.push(paint(g, '#b6aa8a'));
  }

  // b) Costa e pianura meridionale (Saline di Trapani, Nubia, Paceco, fino a Marsala): curva costiera naturale senza tagli dritti.
  const southPlain: Pt[] = [
    [-1980, 980], [2300, 980], [6500, 1200], [9500, 8500], [6000, 18000],
    [-2800, 18000], [-3600, 12500], [-2500, 7200], [-2100, 4900], [-1820, 3400], [-2040, 2150],
  ];
  const plainGeo = new THREE.ShapeGeometry(new THREE.Shape(southPlain.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, -0.15, 0);
  parts.push(paint(plainGeo, '#94986c'));

  // c) Vasche colorate delle Saline di Trapani e Paceco (x ~ -1960..920, z ~ 1040..5400):
  //    palette reale ad alto contrasto: rosa salmone (Dunaliella), rosso salino, turchese salmastro, ocra caldo, bianco sale.
  const SALINE_COLS = ['#d65d5a', '#bf4c52', '#2f8296', '#246b82', '#529a9e', '#c6934c', '#d4a962', '#f2eee2'];
  const pos: number[] = [], col: number[] = [];
  const tmpC = new THREE.Color();
  const pushQuad = (x0: number, z0: number, x1: number, z1: number, y: number, hex: string) => {
    tmpC.set(hex);
    pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
    for (let i = 0; i < 6; i++) col.push(tmpC.r, tmpC.g, tmpC.b);
  };

  // Griglia organica di vasche tra il porto di Trapani e Nubia/Paceco (con argini chiari da 28 m tra vasche)
  let seed = 1337;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let row = 0; row < 17; row++) {
    const z0 = 1040 + row * 255;
    const z1 = z0 + 220;
    const westEdge = -1960 + Math.sin(row * 0.45) * 130 - Math.max(0, row - 11) * 60;
    const eastEdge = 920 - Math.max(0, row - 8) * 65;
    pushQuad(westEdge - 20, z0 - 18, eastEdge + 20, z1 + 18, 0.25, '#c4b89c');
    let x = westEdge;
    while (x + 150 < eastEdge) {
      const w = 175 + Math.floor(rand() * 220);
      const x1 = Math.min(eastEdge, x + w);
      const r = rand();
      const hex = SALINE_COLS[Math.floor(r * SALINE_COLS.length)];
      pushQuad(x, z0, x1 - 28, z1, 0.65, hex);
      if (r > 0.80) {
        const sx = (x + x1) * 0.5, sz = z0 - 8;
        const h = 10 + rand() * 6, b = 18;
        tmpC.set('#f6f3ea');
        const apex = [sx, 0.7 + h, sz];
        const p = [[sx - b, 0.7, sz - b], [sx + b, 0.7, sz - b], [sx + b, 0.7, sz + b], [sx - b, 0.7, sz + b]];
        for (let k = 0; k < 4; k++) {
          const a = p[k], c2 = p[(k + 1) % 4];
          pos.push(a[0], a[1], a[2], c2[0], c2[1], c2[2], apex[0], apex[1], apex[2]);
          for (let q = 0; q < 3; q++) col.push(tmpC.r, tmpC.g, tmpC.b);
        }
      }
      x = x1;
    }
  }
  if (pos.length) {
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    sg.computeVertexNormals();
    parts.push(sg);
  }

  // Mulini iconici delle Saline di Trapani (4 sagome ben visibili: torre chiara + tetto conico rosso mattone)
  const MILLS: Pt[] = [[-1680, 1980], [-1450, 2860], [-1620, 3620], [-1280, 4240]];
  for (const [mx, mz] of MILLS) {
    parts.push(paint(new THREE.CylinderGeometry(7, 9.5, 22, 7).translate(mx, 11.5, mz), '#e6dfd0'));
    parts.push(paint(new THREE.ConeGeometry(9.5, 9, 7).translate(mx, 27, mz), '#a94c34'));
  }

  // d) Skyline HLOD di Trapani dai veri edifici LiDAR (celle 55x55 m, solo x < 2100 così non tocca il pendio di Erice)
  if (cityData?.buildings?.length) {
    const CELL = 55;
    const grid = new Map<string, { sx: number; sz: number; sh: number; n: number; maxH: number }>();
    for (const b of cityData.buildings) {
      if (!b.pts.length) continue;
      let cx = 0, cz = 0;
      for (const [x, z] of b.pts) { cx += x; cz += z; }
      cx /= b.pts.length; cz /= b.pts.length;
      if (cx > 2100) continue; // solo pianura di Trapani & Casa Santa
      const k = `${Math.floor(cx / CELL)},${Math.floor(cz / CELL)}`;
      let c = grid.get(k);
      if (!c) { c = { sx: 0, sz: 0, sh: 0, n: 0, maxH: 0 }; grid.set(k, c); }
      c.sx += cx; c.sz += cz; c.sh += b.h; c.n++; if (b.h > c.maxH) c.maxH = b.h;
    }

    const bPos: number[] = [], bCol: number[] = [];
    const pushBox = (cx: number, cz: number, wx: number, wz: number, h: number, hex: string) => {
      const cTop = new THREE.Color(hex), cWall = cTop.clone().multiplyScalar(0.84);
      const x0 = cx - wx / 2, x1 = cx + wx / 2, z0 = cz - wz / 2, z1 = cz + wz / 2;
      const q = (a: number[], b: number[], c2: number[], d: number[], colv: THREE.Color) => {
        bPos.push(a[0], a[1], a[2], b[0], b[1], b[2], c2[0], c2[1], c2[2], a[0], a[1], a[2], c2[0], c2[1], c2[2], d[0], d[1], d[2]);
        for (let i = 0; i < 6; i++) bCol.push(colv.r, colv.g, colv.b);
      };
      // Tetto + 4 pareti (niente base sotto terra)
      q([x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0], cTop);
      q([x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1], cWall);
      q([x1, 0, z0], [x0, 0, z0], [x0, h, z0], [x1, h, z0], cWall);
      q([x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1], cWall);
      q([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], cWall);
    };

    const PAL_OLD = ['#d8bd8c', '#cfb07a', '#dfd0b0'];
    const PAL_NEW = ['#ece4d4', '#e3d5be', '#f0ece2', '#dfd2ba'];
    let idx = 0;
    for (const c of grid.values()) {
      const cx = c.sx / c.n, cz = c.sz / c.n;
      const h = Math.min(28, Math.max(7, (c.sh / c.n) * 0.75 + c.maxH * 0.25));
      const fill = Math.min(0.92, 0.45 + c.n * 0.1);
      const pal = cx < -1000 ? PAL_OLD : PAL_NEW;
      pushBox(cx, cz, CELL * fill, CELL * fill, h, pal[idx++ % pal.length]);
    }
    // Punta della falce (Torre di Ligny) e Castello della Colombaia
    pushBox(-2461, -36, 22, 22, 20, '#d2b78a');
    pushBox(-2551, 862, 46, 46, 30, '#cdb084');

    if (bPos.length) {
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
      bg.setAttribute('color', new THREE.Float32BufferAttribute(bCol, 3));
      bg.computeVertexNormals();
      parts.push(bg);
    }
  }

  if (!parts.length) return null;
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

// Dati OSM (già in metri locali, vedi scripts/fetch-osm.mjs) → strade a nastro + edifici estrusi, ciascuno in UNA mesh.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { streetDetails, oneFace, CAT } from './streets';
import { roadNet, embankments, skirts, triIndex, SIDE } from './roadnet';
import { facadeMaterial, tagBuilding, encodeBuildingMeta } from './facades';
import { buildRoute, ANELLO_FARDELLA, ANELLO_LUNGOMARE, ANELLO_CENTRO } from './route';
import { flatTerrain, hazeMaterial, type Terrain } from './terrain';
import { fleetGeometry, fleetMaterial, fleetColor, FLEET_BOX, FLEET_MIX } from './fleet';
import { encodeSalita, decodeSalita } from './salita';
import { detailMaterial } from './ground';
import { addLandmarks, isReplacedByLandmark, ISTITUTI } from './landmarks';
import { buildVegetation, type Vegetation, type Species } from './vegetation';
import { buildUrbanProps, extraParkedSpots } from './urbanProps';
import { buildGraffiti } from './graffiti';
import { buildPlaces } from './places';
import { cullCells, mergeContiguousCells, type CullCell } from './graphics';
import { buildGuardrails, buildSignGeometries, createStreetHardwareMaterial, mapToSteelUV, placeItalianSigns, SIGN, type SignKind } from './signage';
import { hazeColor, reflectSky, reflectSkyOnSea } from './sky';
import { positionWorld, cameraPosition, distance, smoothstep, mix, color, float, time, mx_noise_vec3, mx_noise_float, vec2, vec3, normalize, transformNormalToView } from 'three/tsl';

type Pt = [number, number];
export type CityData = {
  roads: { name: string; w: number; pts: Pt[]; oneway?: 1; alley?: 1; v?: 1; surf?: 'p' | 'c' }[]; // alley: senza marciapiedi; v: viale
  buildings: { h: number; pts: Pt[]; k?: string; s?: string; c?: string; rf?: 'p' | 'f' }[];
  trees?: Pt[];
  treeKinds?: string;
  pois?: [number, number, string][];
  signals?: Pt[];
  stops?: Pt[];
  piers?: Pt[][];
  walls?: Pt[][];
  greens?: { k: 'p' | 'g' | 'f' | 'o'; pts: Pt[] }[];
  land?: Pt[][]; // terraferma e isolotti dalla costa OSM (scripts/fetch-osm.mjs)
  beach?: Pt[][]; // spiagge di sabbia, sulla terraferma a filo della costa
  fuels?: [number, number, number, number, number, number][]; // [x, z, yaw, brand, L, W] (ticket 66)
  pitches?: { s: 'a' | 's' | 't' | 'p' | 'b' | 'm'; pts: Pt[] }[];
  villas?: { n: 'm' | 'p'; pts: Pt[]; paths: Pt[][] }[];
};

export const SEA_Y = -0.8; // pelo dell'acqua: sotto la banchina (0) e sopra il fondo della sabbia in discesa

// Palette per quartiere (ticket 17):
// - Centro storico (x < -1000): tufo dorato, ocra calda e rosa antico;
// - Città nuova / Via Fardella (-1000..1200): intonaci chiari e pastello delle palazzine;
// - Casa Santa (1200..4200): intonaci mediterranei caldi (crema, pesca, sabbia);
// - Erice (x > 4200): pietra calcarea grigio-beige del borgo medievale.
const FACADES_OLD = ['#d8b982', '#cca66d', '#dec596', '#c89e68', '#d7b488', '#bfa074', '#d4ae84'];
// Ticket 32: in Via Fardella e Casa Santa anche salmone, giallo paglia, cotto e grigio cemento (foto di riferimento).
// Ticket 71: tinte campionate dalle foto Commons di Via Fardella e Piazza Vittorio Emanuele (tinta e saturazione della
// foto, luminosità dell'intonaco al sole; docs/research/71-fardella.md): bianco caldo dei palazzi anni '60, crema
// neoclassico, giallo paglia, ocra, beige ocra, rosa antico e un mattone raro (palazzi liberty all'inizio di Via Fardella).
const FACADES_NEW = ['#eee8d8', '#e3d3b4', '#e8d690', '#e2bd80', '#dcc39f', '#e3cfb7', '#dcd1a5', '#d9b0aa', '#e6dccb', '#cfc9bd', '#e3b49a', '#c08866'];
const FACADES_CASA = ['#eddcc0', '#e7c8a6', '#e4d2b4', '#eed8be', '#dfc29e', '#ece2ce', '#e2bba0'];
const FACADES_ERICE = ['#b8a382', '#ad9675', '#c2ad8a', '#a48d6c', '#b9a180', '#aa9474']; // calcare caldo (ticket 32)
const CASA_X = 1200, ERICE_X = 4200;

/** pre: public/data/salita.bin (salita.ts); senza, linee della rete e terreno si calcolano da capo, con lo stesso risultato. */
export function buildCity(data: CityData, scene: THREE.Scene, world: any, terrain: Terrain = flatTerrain(), pre?: Uint8Array) {
  cullBatches.length = 0;
  veg = null;
  // Terreno: Trapani è piatta. La terraferma viene dalla costa OSM, con una banchina di pietra lungo la riva; sotto c'è
  // il mare, senza fondo: chi esce dalla banchina cade in acqua (car.ts lo fa galleggiare e poi lo riporta in strada).
  const polys = data.land ?? [[[-3000, -3000], [3000, -3000], [3000, 3000], [-3000, 3000]]];
  const landGeo = mergeGeometries(polys.map((pts) =>
    new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2)))!;
  const land = new THREE.Mesh(landGeo, new THREE.MeshStandardMaterial({ color: '#a69c7d', roughness: 1 }));
  land.receiveShadow = true;
  land.name = 'terraferma';
  scene.add(land);
  // Riva: banchina verticale di pietra, tranne davanti alle spiagge dove la sabbia scende in acqua per 10 m.
  const beaches = data.beach ?? [];
  const quay: number[] = [], shoal: number[] = [];
  for (const pts of polys) for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, bz - az) || 1;
    const mid: Pt = [(ax + bx) / 2, (az + bz) / 2];
    let nx = -(bz - az) / l, nz = (bx - ax) / l; // normale verso terra
    if (!inPoly([mid[0] + nx * 1.5, mid[1] + nz * 1.5], pts)) { nx = -nx; nz = -nz; }
    // la sabbia OSM non arriva sempre fino alla linea di costa: si cerca fino a 12 m nell'entroterra
    if (beaches.some((b) => [1.5, 6, 12].some((k) => inPoly([mid[0] + nx * k, mid[1] + nz * k], b)))) {
      const [cx, cz, dx, dz] = [bx - nx * 10, bz - nz * 10, ax - nx * 10, az - nz * 10];
      shoal.push(ax, 0.02, az, bx, 0.02, bz, cx, -1.6, cz, ax, 0.02, az, cx, -1.6, cz, dx, -1.6, dz);
    } else quay.push(ax, 0, az, bx, 0, bz, bx, -2, bz, ax, 0, az, bx, -2, bz, ax, -2, az);
  }
  const tris = (v: number[]) => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; };
  scene.add(new THREE.Mesh(tris(quay), new THREE.MeshStandardMaterial({ color: '#a39b88', roughness: 0.95, side: THREE.DoubleSide })));
  const sand = new THREE.MeshStandardMaterial({ color: '#e2cd9c', roughness: 1, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(tris(shoal), sand));
  // Collisioni del suolo: terraferma + sabbia in discesa, nei due versi (Jolt ignora le facce posteriori).
  const ground = [...landGeo.toNonIndexed().getAttribute('position').array, ...shoal];
  for (let i = 0, n = ground.length; i < n; i += 9) ground.push(...ground.slice(i + 6, i + 9), ...ground.slice(i + 3, i + 6), ...ground.slice(i, i + 3));
  world.createStaticMeshQueued({ key: 'suolo', positions: Float32Array.from(ground), indices: Uint32Array.from({ length: ground.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });
  if (beaches.length) {
    const b = new THREE.Mesh(mergeGeometries(beaches.map((pts) =>
      new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2)))!, sand);
    b.position.y = 0.02;
    b.receiveShadow = true;
    b.name = 'spiaggia';
    scene.add(b);
  }
  const seaMesh = Object.assign(sea(), { name: 'mare' });
  reflectSkyOnSea(seaMesh.material);
  scene.add(seaMesh);
  // Abitato: celle di 20 m con un vertice di edificio entro una cella. Fuori, niente marciapiedi né arredo, e in salita
  // le strade hanno la sezione completa (banchine e scarpate).
  const built = new Set<number>(), bk = (x: number, z: number) => (Math.floor(x / 20) + 4096) * 8192 + Math.floor(z / 20) + 4096;
  for (const b of data.buildings) for (const [x, z] of b.pts) built.add(bk(x, z)); // anche le case del ticket 49 (LiDAR, Microsoft)
  const builtUp = ([x, z]: Pt) => { for (let dz = -20; dz <= 20; dz += 20) for (let dx = -20; dx <= 20; dx += 20) if (built.has(bk(x + dx, z + dz))) return true; return false; };
  // Rete stradale, un solo sistema in piano e in salita (roadnet.ts, streets.ts): prima le linee 3D di tutte le strade
  // (in salita levigate, incroci a quota comune), poi carreggiate, incroci, marciapiedi, banchine e arredo dalla loro
  // linea, poi le scarpate; il terreno si adatta a tutto questo con una regola sola, e solo dopo mesh e collisioni.
  const saved = pre && decodeSalita(pre);
  const net = saved ?? decodeSalita(encodeSalita({ ...roadNet(data.roads, terrain.Hn), drops: [] })); // al cm, come il precalcolo
  const roads3 = data.roads.map((r, i) => ({ ...r, pts: net.lines[i] }));
  data.roads.forEach((r, i) => { if (net.hill[i]) r.pts = net.lines[i].map(([x, z]): Pt => [x, z]); }); // pianta per traffico, percorsi, minimappa
  // Le strade che salgono a Erice (provinciali e regionali): niente marciapiedi né sosta.
  const bare = (id: number) => /Strada (Provinciale|Regionale)/.test(data.roads[id].name);
  const details = streetDetails(roads3, net.hill, builtUp, bare);
  // Le scarpate si fermano sulle superfici dure di tutte le strade.
  const hardTris: number[] = [], hardOwn: number[] = [], driveTris: number[] = [];
  for (const P of details.parts) for (let t = 0; t < P.cat.length; t++) if (P.cat[t] !== CAT.kerb && P.cat[t] !== CAT.paint) {
    for (let k = 0; k < 9; k++) hardTris.push(P.pos[t * 9 + k]);
    hardOwn.push(P.own[t]);
    if (P.cat[t] === CAT.road || P.cat[t] === CAT.junction) for (let k = 0; k < 9; k++) driveTris.push(P.pos[t * 9 + k]);
  }
  const hard = triIndex(hardTris, hardOwn), drive = triIndex(driveTris);
  const segs = data.roads.flatMap((r, i) => net.lines[i].slice(1).map((b, k): [number, number, number, number, number, number, number] => { const a = net.lines[i][k]; return [a[0], a[1], a[2], b[0], b[1], b[2], r.w / 2 + SIDE]; }));
  const soft = embankments(details.chains, (x, z, skip, eps) => hard.top(x, z, skip, eps), segs, terrain.Hn, terrain.colorAt, (x, z) => builtUp([x, z])); // muri di sostegno nell'abitato (ticket 50)
  // In salita grafica e fisica sono gli stessi triangoli: asfalto, banchine, piano dei marciapiedi, scarpate e raccordi.
  // Il terreno a maglie di 10 m scende sotto le scarpate; il loro bordo esterno si posa poi sul terreno, e si ripete.
  // L'ultima volta il bordo entra 15 cm nel terreno: tra un vertice e l'altro il terreno piega, così non resta luce.
  const H = details.hill;
  if (!saved) {
    terrain.fit(H.pos, soft.pos);
    for (const i of soft.outer) soft.pos[i + 1] = terrain.H(soft.pos[i], soft.pos[i + 2]);
    // il terreno solo scende: la seconda volta bastano i triangoli col bordo esterno, gli unici cambiati
    const moved: number[] = [];
    for (const t of new Set(soft.outer.map((i) => i - (i % 9)))) for (let k = 0; k < 9; k++) moved.push(soft.pos[t + k]);
    terrain.fit([], moved);
  }
  const drops = saved?.drops ?? terrain.drops();
  terrain.lower(drops); // al cm, come il precalcolo
  for (const i of soft.outer) soft.pos[i + 1] = terrain.H(soft.pos[i], soft.pos[i + 2]) - 0.15;
  const sk = skirts(H.pos, H.cat, soft.pos, terrain.H, CAT.paint); // muri a piombo sotto i bordi sospesi (ticket 50)
  soft.pos = concat(soft.pos, sk.pos); soft.col = concat(soft.col, sk.col);
  const salita = saved ? pre : encodeSalita({ ...net, drops }); // per npm run salita e per il test che lo confronta
  const hillSolid = concat(H.road, soft.pos, soft.rail), surface = triIndex(concat(hillSolid, details.solid));
  terrain.build(scene);
  terrain.colliders(world);
  /** Quota della superficie: la più alta tra strade in salita e marciapiedi, altrimenti il terreno (o il suolo a 0). */
  const level = (x: number, z: number) => surface.top(x, z) ?? terrain.H(x, z);

  // Grafica. In piano: asfalto sempre visibile, dettagli (marciapiedi, segnaletica) vicino. In salita una mesh a celle
  // con i colori del terreno (strade, marciapiedi, scarpate, guardrail SP31) che resta visibile fino a 1,5 km (+0 draw call).
  const asphalt = new THREE.Mesh(details.asphalt, detailMaterial(null));
  asphalt.receiveShadow = true;
  asphalt.name = 'asfalto';
  scene.add(asphalt);
  const guard = buildGuardrails(details.guardSpans, terrain.H, (x, z) => drive.all(x, z).length > 0);
  if (H.pos.length + soft.pos.length + guard.pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(concat(H.pos, soft.pos, soft.rail, guard.pos), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(concat(H.col, soft.col, soft.railCol, guard.col), 3));
    g.computeVertexNormals();
    const m = hazeMaterial();
    m.side = THREE.DoubleSide; // pareti dei cordoli, testate e guardrail
    scene.add(split(g, m, 1500, false, 380, 'strade-salita'));
  }
  // A pezzi da 60k triangoli: una mesh unica da centinaia di migliaia Jolt non riesce a costruirla (e il kit la scarta).
  if (hillSolid.length) {
    const p = oneFace(hillSolid), CH = 60000 * 9;
    for (let o = 0; o < p.length; o += CH) {
      const part = p.subarray(o, Math.min(p.length, o + CH));
      world.createStaticMeshQueued({ key: 'strade in salita ' + o / CH, positions: part, indices: Uint32Array.from({ length: part.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });
    }
  }
  // Percorsi di gara sgombri: niente auto in sosta entro 8 m dalla linea (i circuiti di Burnout sono chiusi).
  const race = [ANELLO_FARDELLA, ANELLO_LUNGOMARE, ANELLO_CENTRO].map((a) => buildRoute(data, a).pts);
  // Ticket 68: anche in salita, se la strada sotto l'auto è quasi piana (le auto in sosta non beccheggiano: al più ~5%).
  const parkFree = ([x, z, a]: number[]) => Math.abs(level(x + Math.sin(a) * 2, z + Math.cos(a) * 2) - level(x - Math.sin(a) * 2, z - Math.cos(a) * 2)) < 0.2
    && !race.some((pts) => pts.some((p, i) => segDist(x, z, p, pts[(i + 1) % pts.length]) < 8));
  const cityParked = details.parked.filter(parkFree);
  // Più auto sui viali larghi (Milestone 3): stesse regole, quindi solide e mai sui percorsi di gara (prima erano solo
  // grafiche, sulla carreggiata e anche sull'anello di Via Fardella: ci si passava attraverso).
  const extra = extraParkedSpots(data, roads3, cityParked);
  for (const sp of extra.spots) sp[3] = level(sp[0], sp[1]); // nascevano a quota 0
  const extraCols = extra.cols.filter((_, i) => parkFree(extra.spots[i]));
  const parked = [...cityParked, ...extra.spots.filter(parkFree)];
  scene.add(split(details.geometry, detailMaterial(null, true), 600, false, 450, 'dettagli-piano'));
  world.createStaticMeshQueued({ key: 'marciapiedi', positions: details.solid, indices: Uint32Array.from({ length: details.solid.length / 3 }, (_, i) => i), x: 0, y: 0, z: 0 });

  // Arredo: lampioni (distruttibili nel passo fisso, ticket 26) + segnaletica stradale italiana in atlante (ticket 21)
  // uniti in UN SOLO BatchedMesh con materiale condiviso (+0 draw call).
  const yq = (a: number) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
  const lampGeo = mapToSteelUV(mergeGeometries([
    new THREE.CylinderGeometry(0.07, 0.1, 7, 5).translate(0, 3.5, 0).toNonIndexed(),
    new THREE.BoxGeometry(1.6, 0.08, 0.08).translate(0.75, 6.9, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.5, 0.12, 0.25).translate(1.4, 6.85, 0).toNonIndexed(),
  ])!);
  // sul marciapiede (o dove finisce, nelle curve); mai sull'asfalto (marciapiede che entra in un'altra strada)
  const lamps = details.lamps.filter(([x, z]) => [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([dx, dz]) => !drive.all(x + dx, z + dz).length)).map(([x, z, a]) => [x, z, a, level(x, z)]);
  const signs = placeItalianSigns(roads3, net.hill, bare, lamps, level, (x, z) => drive.all(x, z).length > 0, data.signals ?? []);
  const signGeos = buildSignGeometries();
  const lampRefs: { mesh: THREE.BatchedMesh; idx: number }[] = [];
  const breakAt: number[][] = [], breakRefs: { mesh: THREE.BatchedMesh; idx: number }[] = [];
  if (lamps.length + signs.length) {
    const usedKinds = new Set<SignKind>(signs.map((s) => s.kind));
    let maxVerts = lampGeo.getAttribute('position').count;
    for (const k of usedKinds) maxVerts += signGeos.get(k)!.getAttribute('position').count;
    const hwMat = createStreetHardwareMaterial();
    const bm = new THREE.BatchedMesh(lamps.length + signs.length, maxVerts, 0, hwMat);
    bm.name = 'lampioni-cartelli';
    bm.castShadow = false; bm.receiveShadow = true; bm.frustumCulled = false; bm.sortObjects = false; bm.perObjectFrustumCulled = false;
    lampGeo.computeBoundingSphere();
    const lampGid = bm.addGeometry(lampGeo);
    const signGids = new Map<SignKind, number>();
    for (const k of usedKinds) {
      const g = signGeos.get(k)!;
      g.computeBoundingSphere();
      signGids.set(k, bm.addGeometry(g));
    }
    const m4 = new THREE.Matrix4(), qy = new THREE.Quaternion(), sv = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const byCell = new Map<string, { ids: number[]; sx: number; sy: number; sz: number; xyz: number[] }>();
    const regCell = (iid: number, x: number, y: number, z: number) => {
      const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      let b = byCell.get(k);
      if (!b) { b = { ids: [], sx: 0, sy: 0, sz: 0, xyz: [] }; byCell.set(k, b); }
      b.ids.push(iid); b.sx += x; b.sy += y; b.sz += z; b.xyz.push(x, y, z);
    };
    lamps.forEach(([x, z, a, y = 0], i) => {
      const iid = bm.addInstance(lampGid);
      bm.setMatrixAt(iid, m4.compose(pv.set(x, y, z), qy.setFromAxisAngle(up, a), sv));
      lampRefs[i] = { mesh: bm, idx: iid };
      regCell(iid, x, y, z);
    });
    // cartelli per tipo: su WebGPU istanze consecutive con la stessa geometria = una draw call sola
    for (const s of [...signs].sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0))) {
      const iid = bm.addInstance(signGids.get(s.kind)!);
      bm.setMatrixAt(iid, m4.compose(pv.set(s.x, s.y, s.z), qy.setFromAxisAngle(up, s.yaw), sv));
      regCell(iid, s.x, s.y, s.z);
      // si rompono come i lampioni (ticket 44); il semaforo a bandiera ha il braccio a sbalzo (5° valore = 1)
      breakAt.push([s.x, s.z, s.yaw, s.y, s.kind === SIGN.TL_GREEN || s.kind === SIGN.TL_RED ? 1 : 0]);
      breakRefs.push({ mesh: bm, idx: iid });
    }
    for (const b of byCell.values()) {
      const n = b.ids.length, c = new THREE.Vector3(b.sx / n, b.sy / n, b.sz / n);
      cullBatches.push(...cullCells(bm, c, NEAR + CELL * 0.71, b.ids, b.xyz, 8)); // pali 7 m, cartelli più bassi
    }
    scene.add(bm);
  }
  lampGeo.dispose();
  for (const g of signGeos.values()) g.dispose();
  // Aloni caldi dei lampioni accesi solo al tramonto/sera (0 draw call di giorno, 1 BatchedMesh di sera).
  const glowGeo = new THREE.SphereGeometry(0.42, 6, 5).translate(1.4, 6.72, 0).toNonIndexed();
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffcf7d', transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending });
  const lampGlow = instances(glowGeo, glowMat, lamps, undefined, undefined, false, 450, 'aloni-lampioni');
  lampGlow.visible = false;
  scene.add(lampGlow);
  const props = breakableProps([...lamps, ...breakAt], [...lampRefs, ...breakRefs]);
  // Auto in sosta (ticket 43): le sagome della flotta in un solo BatchedMesh, sagoma e angolo nel colore d'istanza.
  // ponytail: il culling per istanza usa la sfera della berlina; il furgone (più alto) può sparire mezzo secondo prima
  // sul bordo dello schermo. Sfera per geometria se si nota.
  const PARKED = ['#d9d6cf', '#8c9196', '#2c3036', '#6d2a2a', '#2f4a63', '#b9b4a6', '#54606b', '#f0eee8'];
  const parkShape = (i: number) => FLEET_MIX[(i * 7) % FLEET_MIX.length];
  const parkedMat = fleetMaterial('batched', false);
  reflectSky(parkedMat);
  const parkedRefs: { mesh: THREE.BatchedMesh; idx: number }[] = [];
  scene.add(instances(fleetGeometry('batched').translate(0, 0.6, 0), parkedMat, parked, undefined, parkedRefs, true, NEAR, 'auto-sosta'));
  parked.forEach(([, , a], i) => parkedRefs[i].mesh.setColorAt(parkedRefs[i].idx, fleetColor(i < cityParked.length ? PARKED[(i * 37) % PARKED.length] : extraCols[i - cityParked.length], parkShape(i), a)));
  const cars = parkedCars(world, parked.map(([x, z, a, y], i) => ({ x, y: y + 0.7, z, a, ...FLEET_BOX[parkShape(i)], ref: parkedRefs[i], shape: parkShape(i) })));

  // Edifici: ExtrudeGeometry triangola anche il tetto; il colore per-edificio sta nei vertici.
  const parts: THREE.BufferGeometry[] = [], roofParts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color(), cOsm = new THREE.Color();
  const tanks: [number, number, number, number][] = [], hidden = new Set<THREE.BufferGeometry>(), cellOf: string[] = [];
  data.buildings.forEach((b, i) => {
    if (b.pts.length < 3) return;
    const cx = b.pts.reduce((s, p) => s + p[0], 0) / b.pts.length, cz = b.pts.reduce((s, p) => s + p[1], 0) / b.pts.length;
    if (b.h <= 6.8 && (data.fuels ?? []).some(([fx, fz]) => Math.hypot(cx - fx, cz - fz) < 9.5)) return; // pensilina benzinaio sostituita da places.ts (ticket 66)
    const ligny = Math.hypot(cx - LIGNY[0], cz - LIGNY[1]) < 30;
    const replaced = ligny || isReplacedByLandmark(cx, cz);
    if (ligny) b = { ...b, h: 15 }; // si disegna il modello di landmarks.ts; resta la collisione
    // Sul pendio: base sotto il punto più basso del lotto, e il palazzo si allunga verso valle (piano in più a valle).
    const hs = b.pts.map(([x, z]) => terrain.H(x, z)), lo = Math.min(...hs), hi = Math.max(...hs);
    const y0 = hi > 0 ? lo - 0.5 : 0, depth = b.h + (hi > 0 ? hi - lo + 0.5 : 0);
    // Cisterne d'acqua sui tetti delle palazzine: tipiche della Sicilia (una o due, a caso fisso).
    const rr = ((i * 40503) >>> 0) % 100;
    if (cx > -1000 && cx < ERICE_X && b.h > 9 && rr < 70 && !replaced && inPoly([cx, cz], b.pts)) {
      tanks.push([cx, cz, rr, y0 + depth]);
      if (rr < 30 && inPoly([cx + 2.2, cz], b.pts)) tanks.push([cx + 2.2, cz, rr * 2, y0 + depth]);
    }
    const shape = new THREE.Shape(b.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = dropBottomCap(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }));
    g.rotateX(-Math.PI / 2).translate(0, y0, 0);
    const zone = cx < -1000 ? 1 : cx > ERICE_X ? 2 : cx > CASA_X ? 3 : 0;
    const pal = zone === 1 ? FACADES_OLD : zone === 2 ? FACADES_ERICE : zone === 3 ? FACADES_CASA : FACADES_NEW;
    const r = ((i * 2654435761) >>> 0) / 4294967296;
    const ist = ISTITUTI.find((s) => inPoly([cx, cz], s.poly)); // carcere, ospedale e Cittadella della Salute (ticket 67): edifici pubblici
    const colHex = ligny ? '#cdb084' : (ist?.tinte ?? pal)[Math.floor(r * 7919) % (ist?.tinte ?? pal).length];
    c.set(colHex);
    // Colore reale OSM se presente (armonizzato con la palette siciliana così non stona sotto il sole)
    if (!ligny && !ist && b.c) c.lerp(cOsm.set(b.c), 0.62);
    const seed = ligny ? -1 : zone + r * 0.99;
    const bmeta = ligny ? 0 : ist ? encodeBuildingMeta(undefined, 'v') : encodeBuildingMeta(b.s, b.k);
    // piani contati dal suolo di ogni parete: terreno, o strada, marciapiede e scarpata lì davanti (a 1 m), se più alti;
    // sempre almeno 3 m di palazzo sopra
    // (una volta per angolo del lotto: i vertici delle pareti sono gli angoli; in piano fuori da Erice e Casa Santa niente)
    const gp = hi > 0 && (hi - lo > 0.3 || zone >= 2) ? b.pts.map(([x, z]) => Math.min(depth - 3, Math.max(level(x, z), level(x + 1, z), level(x - 1, z), level(x, z + 1), level(x, z - 1)) - lo)) : null;
    const gk = (x: number, z: number) => Math.round(x * 4) * 131071 + Math.round(z * 4), gm = new Map<number, number>();
    if (gp) b.pts.forEach(([x, z], j) => gm.set(gk(x, z), gp[j]));
    const gndAt = (x: number, z: number) => gm.get(gk(x, z)) ?? 0;
    tagBuilding(g, c, depth, seed, bmeta, gp ? gndAt : undefined);
    parts.push(g);
    cellOf.push(`${Math.floor(cx / 400)},${Math.floor(cz / 400)}`);
    if (replaced) hidden.add(g);
    // Tetti a falde con tegole nel borgo di Erice e sugli edifici OSM con roof:shape a falde (solo grafica: la fisica usa i muri estrusi).
    if ((zone === 2 || (b.rf === 'p' && b.h < 16)) && !replaced) {
      const roof = pitchedRoof(b.pts, y0 + depth, depth);
      if (roof) { tagBuilding(roof, c, depth, seed, bmeta); roofParts.push(roof); }
    }
  });
  // Collisioni edifici: una mesh statica per cella di 400 m, vertici condivisi, stessa geometria che si vede e stesso ordine
  // a ogni avvio (determinismo). Una mesh sola e non indicizzata esauriva i 128 MB fissi di Jolt con le impronte del ticket 49.
  const byCell = new Map<string, THREE.BufferGeometry[]>();
  parts.forEach((g, i) => (byCell.get(cellOf[i]) ?? byCell.set(cellOf[i], []).get(cellOf[i])!).push(g));
  for (const [k, gs] of byCell) {
    const ix = new Map<string, number>(), pos: number[] = [], ind: number[] = [];
    for (const g of gs) {
      const a = g.getAttribute('position').array, n = g.index ? g.index.count : a.length / 3;
      for (let t = 0; t < n; t++) {
        const v = (g.index ? g.index.getX(t) : t) * 3, key = `${a[v]},${a[v + 1]},${a[v + 2]}`;
        let j = ix.get(key);
        if (j === undefined) { j = pos.length / 3; ix.set(key, j); pos.push(a[v], a[v + 1], a[v + 2]); }
        ind.push(j);
      }
    }
    world.createStaticMeshQueued({ key: 'edifici ' + k, positions: Float32Array.from(pos), indices: Uint32Array.from(ind), x: 0, y: 0, z: 0 });
  }
  const visParts = hidden.size ? parts.filter((g) => !hidden.has(g)) : parts;
  const shown = mergeGeometries(roofParts.length ? visParts.concat(roofParts) : visParts)!;
  const tankGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.3, 10).translate(0, 0.95, 0).toNonIndexed();
  const legs = new THREE.BoxGeometry(1.1, 0.3, 1.1).translate(0, 0.15, 0).toNonIndexed();
  const TANKS = ['#e8e4da', '#cfd6dc', '#d9cdb3', '#9aa4ad'];
  scene.add(instances(mergeGeometries([tankGeo, legs])!, new THREE.MeshStandardMaterial({ roughness: 0.5 }), tanks, (i) => TANKS[tanks[i][2] % TANKS.length], undefined, false, NEAR, 'cisterne'));
  scene.add(Object.assign(landmarks(), { name: 'monumenti-colombaia' }));
  parts.forEach((g) => g.dispose());
  roofParts.forEach((g) => g.dispose());
  // celle da 600 m spente oltre ~1,8 km: lì la nebbia (fogFar 1800) li ha già cancellati e da Erice c'è lo skyline HLOD
  scene.add(split(shown, facadeMaterial(), 1400, true, 600, 'edifici'));
  // la sagoma della città resta visibile fino alla foschia; le Mura di Tramontana stanno fuori da strade e marciapiedi
  const paved = (x: number, z: number) => drive.all(x, z).length > 0 || hard.top(x, z) !== null;
  const lmk = addLandmarks(scene, level, paved, SEA_Y);

  world.pumpMeshQueue(Infinity); // tutte subito (suolo, marciapiedi, edifici): con un tetto, l'ultima restava in coda

  // Alberi OSM (filari di Via Fardella, Villa Margherita, piazze): la grafica sta in vegetation.ts con la specie OSM,
  // qui restano i soli tronchi solidi, invariati (determinismo). Vicino al mare, senza specie nota, sono palme.
  const coast = (data.land ?? []).flat();
  const nearSea = ([x, z]: Pt) => coast.some(([a, b]) => Math.abs(a - x) < 90 && Math.abs(b - z) < 90 && Math.hypot(a - x, b - z) < 90);
  const SPECIES: Record<string, Species> = { p: 'palm', f: 'ficus', o: 'olive', n: 'pine', b: 'broad' };
  // Sugli spartitraffico di Via Fardella OSM li dà latifoglie: sono ficus a chioma tonda (foto Commons 2013-2016, ticket 71).
  const onMedian = ([x, z]: Pt) => details.medians.some(([a, b]) => Math.abs(a - x) < 6 && Math.abs(b - z) < 6);
  const osmTrees = (data.trees ?? []).map(([x, z], i): [number, number, Species] => [x, z, onMedian([x, z]) ? 'ficus' : SPECIES[data.treeKinds?.[i] ?? '_'] ?? (nearSea([x, z]) ? 'palm' : 'broad')]);
  const palms = (data.trees ?? []).filter(nearSea);
  const trees = (data.trees ?? []).filter((p) => !nearSea(p));
  world.createStaticCompound(palms.map(([x, z]) => ({ x, y: 1.5, z, hx: 0.25, hy: 1.5, hz: 0.25 })));
  if (trees.length) world.createStaticCompound(trees.map(([x, z]) => ({ x, y: level(x, z) + 1.5, z, hx: 0.25, hy: 1.5, hz: 0.25 })));

  // Vegetazione mediterranea sui versanti (ticket 19): pini, cipressi, ulivi, macchia e agavi da WorldCover + Sentinel-2.
  // Esclude carreggiate, incroci e marciapiedi (`hard`), lasciando crescere macchia e agavi sul lato esterno delle scarpate (`level`).
  // Verde urbano (Milestone 4): specie OSM, filari di palme e oleandri sui viali a mare, parchi, aiuole e prati.
  veg = buildVegetation(scene, terrain, segs, data.buildings, (x, z) => hard.top(x, z) !== null || details.solid.length > 0 && surface.top(x, z) !== null && terrain.H(x, z) === 0, level, {
    trees: osmTrees,
    greens: data.greens ?? [],
    promenades: data.roads.filter((r) => /Lungomare|Dante Alighieri|Regina Elena/i.test(r.name)),
    medians: details.medians,
    planes: details.planes,
    hedges: details.hedges,
    villas: data.villas ?? [],
    pitches: data.pitches ?? [],
    onLand: (x, z) => polys.some((pts) => inPoly([x, z], pts)),
  });
  // alberi e oleandri nuovi: solidi come gli alberi OSM (aggiunti dopo, l'ordine dei corpi esistenti non cambia)
  if (veg.solid.length) world.createStaticCompound(veg.solid.map(([x, y, z, h, hy]) => ({ x, y, z, hx: h, hy, hz: h })));
  // Mura di Tramontana (Milestone 5): solide, aggiunte in coda come le piante
  world.createStaticCompound(lmk.solid.map(([x, y, z, hx, hy, hz, a]) => ({ x, y, z, hx, hy, hz, rotation: yq(a) })));
  // Volumetria 3D urbana, micro-arredo italiano, muretti a secco, auto in sosta grafiche e Porto vivo (Milestone 3, solo grafica).
  const urban = buildUrbanProps(data, roads3, scene, level, (x, z) => drive.all(x, z).length > 0, SEA_Y);
  cullBatches.push(...urban.cull);
  // Graffiti Inzaiamo solo su muri naturalmente vuoti (muri di sostegno, muri di cinta: ticket 53, +1 draw call max).
  const graf = buildGraffiti(data, scene, level, paved, urban.builtWalls, soft);
  cullBatches.push(...graf.cull);
  // Luoghi procedurali OSM (ticket 66): 21 benzinai con pensiline/totem, 72 campetti sportivi, Villa Margherita e Villa Pepoli (+1 draw call max).
  const places = buildPlaces(data, scene, level);
  cullBatches.push(...places.cull);
  if (places.solid.length) world.createStaticCompound(places.solid.map(([x, y, z, hx, hy, hz, a]) => ({ x, y, z, hx, hy, hz, rotation: yq(a) })));

  // Partenza: a metà del tratto più lungo di Via Fardella, rivolti lungo la strada.
  const fardella = data.roads.filter((r) => r.name.includes('Fardella') && r.pts.length > 1)
    .sort((a, b) => b.pts.length - a.pts.length)[0] ?? data.roads[0];
  const m = Math.floor((fardella.pts.length - 1) / 2);
  const [x0, z0] = fardella.pts[m], [x1, z1] = fardella.pts[m + 1];
  const treeY = trees.map(([x, z]): [number, number, number] => [x, z, level(x, z)]);
  // debug: tutto quello che serve alla verifica della rete (tests/rete.ts)
  return { x: x0, z: z0, heading: Math.atan2(-(z1 - z0), x1 - x0), level, salita, graffiti: graf.spots, stepProps: (h: number, x: number, y: number, z: number, yaw: number, vx: number, vz: number) => { cars.step(x, y, z, Math.hypot(vx, vz)); return props.step(h, x, y, z, yaw, vx, vz); }, resetProps: () => { props.reset(); cars.reset(); }, brokenProps: props.broken, movedCars: cars.moved, replayTrack: cars.track, updateLandmarks: lmk.update, setLampGlow: (n: number) => { lampGlow.visible = n > 0.15; glowMat.opacity = Math.min(0.85, n * 0.8); }, debug: { net, parts: details.parts, soft, chains: details.chains, lamps: lamps as [number, number, number, number][], trees: treeY, vegSolid: veg.solid, vegStats: veg.stats, parked: parked as [number, number, number, number][], hillSolid, H: terrain.H, land: polys, data } };
}

const concat = (...a: ArrayLike<number>[]) => { const out = new Float32Array(a.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of a) { out.set(x, o); o += x.length; } return out; };

/** Toglie il fondo di un'estrusione senza smusso (prima metà del gruppo 0, sotto terra): ¼ dei triangoli in meno. */
function dropBottomCap(g: THREE.ExtrudeGeometry) {
  const cap = g.groups[0].count / 2;
  for (const [k, a] of Object.entries(g.attributes)) g.setAttribute(k, new THREE.BufferAttribute(a.array.slice(cap * a.itemSize), a.itemSize));
  g.clearGroups();
  return g;
}

function paint(g: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color), n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(() => [c.r, c.g, c.b]), 3));
}

// Mare (ticket 20): onde TSL multi-scala, gradiente turchese costiero → blu Tirreno al largo, leggera schiuma sulle
// increspature e foschia atmosferica verso hazeColor (fog: false) per raccordarsi senza stacchi al mare lontano da Erice.
function sea() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.09, metalness: 0.04, fog: false });
  const p = positionWorld.xz;
  const dist = distance(positionWorld, cameraPosition);
  const nearFade = float(1).sub(smoothstep(120, 1400, dist));
  // Due strati di onde direzionali in deriva opposta (onde lunghe di maestrale + increspature fini)
  const w1 = mx_noise_vec3(vec3(p.x.mul(0.055).add(time.mul(0.32)), p.y.mul(0.07).sub(time.mul(0.18)), time.mul(0.16)));
  const w2 = mx_noise_vec3(vec3(p.x.mul(0.19).sub(time.mul(0.45)), p.y.mul(0.16).add(time.mul(0.38)), time.mul(0.28)));
  const amp = float(0.055).add(nearFade.mul(0.085));
  const nx = w1.x.mul(0.75).add(w2.x.mul(0.25)).mul(amp);
  const nz = w1.y.mul(0.75).add(w2.y.mul(0.25)).mul(amp);
  m.normalNode = transformNormalToView(normalize(vec3(nx, 1, nz)));
  // Acqua più turchese attorno alla penisola di Trapani e costa, blu profondo verso il largo/Egadi + leggere creste chiare
  const coastDist = distance(p, vec2(-400, 100));
  const shallow = float(1).sub(smoothstep(1800, 5200, coastDist));
  const crest = smoothstep(0.55, 0.92, mx_noise_float(p.mul(0.09).add(vec2(time.mul(0.25), time.mul(-0.15))))).mul(nearFade).mul(0.18);
  const waterCol = mix(color('#0f3d59'), color('#1b667a'), shallow).add(vec3(crest, crest, crest));
  const hazeAmt = smoothstep(800, 18000, dist).mul(0.72);
  m.colorNode = mix(waterCol, hazeColor, hazeAmt);
  m.roughnessNode = mix(float(0.08), float(0.22), crest.mul(3));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2), m);
  mesh.position.y = SEA_Y;
  mesh.receiveShadow = true;
  return mesh;
}

// Punto dentro poligono (pari/dispari), nel piano x-z.
function inPoly([x, z]: Pt, poly: Pt[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// Raggruppamento in BatchedMesh per riquadri (ticket 22): mantiene il frustum culling per cella/istanza (anche nella
// mappa d'ombra, perObjectFrustumCulled = true) e lo spegnimento per distanza (cullCity), abbattendo le draw call su
// WebGL2 (multi-draw) e WebGPU (celle più larghe + istanze unite in una chiamata sola).
const CELL = 250, NEAR = 350;
const cullBatches: CullCell[] = [];
let veg: Vegetation | null = null;

// Geometria non indicizzata → un BatchedMesh a riquadri di `cellSize` metri (triangoli assegnati per baricentro).
function split(geo: THREE.BufferGeometry, mat: THREE.Material, near: number, shadow: boolean, cellSize: number, name: string) {
  const P = geo.getAttribute('position').array, names = Object.keys(geo.attributes), byCell = new Map<string, number[]>();
  for (let t = 0; t < P.length / 9; t++) {
    const x = (P[t * 9] + P[t * 9 + 3] + P[t * 9 + 6]) / 3, z = (P[t * 9 + 2] + P[t * 9 + 5] + P[t * 9 + 8]) / 3;
    const k = `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`;
    (byCell.get(k) ?? byCell.set(k, []).get(k)!).push(t);
  }
  if (!byCell.size) { geo.dispose(); return new THREE.Group(); }
  const bm = new THREE.BatchedMesh(byCell.size, geo.getAttribute('position').count, 0, mat);
  bm.name = name;
  bm.castShadow = shadow; bm.receiveShadow = true; bm.frustumCulled = false; bm.sortObjects = false;
  // con ombre (o senza celle di culling) resta il culling per istanza di three, che serve anche alla mappa d'ombra
  bm.perObjectFrustumCulled = shadow || near === Infinity;
  mergeContiguousCells(bm);
  // per righe (z, poi x): su WebGPU i riquadri visibili contigui nel buffer diventano una chiamata sola
  const rows = [...byCell].map(([k, tris]) => { const [x, z] = k.split(',').map(Number); return { x, z, tris }; }).sort((a, b) => a.z - b.z || a.x - b.x);
  for (const { tris } of rows) {
    const g = new THREE.BufferGeometry();
    for (const name of names) {
      const a = geo.getAttribute(name), n = a.itemSize * 3, out = new Float32Array(tris.length * n);
      tris.forEach((t, i) => out.set((a.array as Float32Array).subarray(t * n, t * n + n), i * n));
      g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    g.computeBoundingSphere();
    const gid = bm.addGeometry(g), iid = bm.addInstance(gid);
    const c = g.boundingSphere!.center.clone(); // qui la cella è una geometria sola: sfera per il frustum = la sua
    if (near < Infinity) cullBatches.push({ bm, ids: [iid], c, r: near + cellSize * 0.71, vis: true, fc: c, br: g.boundingSphere!.radius });
    g.dispose();
  }
  geo.dispose();
  return bm;
}
function instances(geo: THREE.BufferGeometry, mat: THREE.Material, at: number[][], color?: (i: number) => string, out?: { mesh: THREE.BatchedMesh; idx: number }[], shadow = false, near = NEAR, name = '') {
  if (!at.length) return new THREE.Group();
  geo.computeBoundingSphere();
  const bm = new THREE.BatchedMesh(at.length, geo.getAttribute('position').count, geo.index ? geo.index.count : 0, mat);
  bm.name = name;
  bm.castShadow = shadow; bm.receiveShadow = true; bm.frustumCulled = false; bm.sortObjects = false; bm.perObjectFrustumCulled = shadow;
  const pad = (geo.boundingSphere!.center.length() + geo.boundingSphere!.radius) * at.reduce((m, a) => Math.max(m, a[4] ?? 1), 1);
  const gid = bm.addGeometry(geo), m = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const byCell = new Map<string, { ids: number[]; sx: number; sy: number; sz: number; xyz: number[] }>();
  at.forEach(([x, z, a, y = 0, sc = 1], i) => {
    const iid = bm.addInstance(gid);
    bm.setMatrixAt(iid, m.compose(pv.set(x, y, z), q.setFromAxisAngle(up, a), sv.setScalar(sc)));
    if (color) bm.setColorAt(iid, c.set(color(i)));
    if (out) out[i] = { mesh: bm, idx: iid };
    const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let b = byCell.get(k);
    if (!b) { b = { ids: [], sx: 0, sy: 0, sz: 0, xyz: [] }; byCell.set(k, b); }
    b.ids.push(iid); b.sx += x; b.sy += y; b.sz += z; b.xyz.push(x, y, z);
  });
  for (const b of byCell.values()) {
    const n = b.ids.length, c = new THREE.Vector3(b.sx / n, b.sy / n, b.sz / n);
    cullBatches.push(...cullCells(bm, c, near + CELL * 0.71, b.ids, b.xyz, pad));
  }
  return bm;
}

// Arredo distruttibile nel passo fisso (ticket 26): griglia a celle di 20 m per cercare i pali vicini all'auto,
// caduta deterministica (matrice dell'istanza aggiornata solo sui pali che stanno cadendo) e ripristino a fine gara.
type Prop = { x: number; y: number; z: number; a: number; arm: number; flat: number; mesh: THREE.BatchedMesh; idx: number; state: 0 | 1 | 2; ux: number; uz: number; tilt: number; av: number; slide: number; sv: number };
function breakableProps(at: number[][], refs: { mesh: THREE.BatchedMesh; idx: number }[]) {
  const FLAT = 1.52; // ~87°: il lampione posa a terra senza affondare
  const G = 20, grid = new Map<number, Prop[]>(), key = (cx: number, cz: number) => (cx + 4096) * 8192 + cz + 4096;
  const props: Prop[] = at.map(([x, z, a, y = 0, arm = 0], i) => {
    const p: Prop = { x, y, z, a, arm, flat: FLAT, mesh: refs[i].mesh, idx: refs[i].idx, state: 0, ux: 0, uz: 1, tilt: 0, av: 0, slide: 0, sv: 0 };
    const k = key(Math.floor(x / G), Math.floor(z / G));
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(p);
    return p;
  });
  const active: Prop[] = [], broken: Prop[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3();

  return {
    /** Passo fisso: controlla urto con l'auto (ingombro orientato 1,15 × 2,25 m), anima i pali che cadono. Restituisce quanti pali ha abbattuto ora. */
    step(h: number, x: number, y: number, z: number, yaw: number, vx: number, vz: number) {
      let hits = 0;
      const sp = Math.hypot(vx, vz);
      if (sp > 0.5) {
        const sy = Math.sin(yaw), cy = Math.cos(yaw), gx = Math.floor(x / G), gz = Math.floor(z / G);
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const list = grid.get(key(gx + dx, gz + dz));
          if (!list) continue;
          for (const p of list) {
            if (p.state !== 0 || Math.abs(p.y - y) > 2.5) continue;
            const rx = p.x - x, rz = p.z - z;
            const lx = rx * cy - rz * sy, lz = rx * sy + rz * cy; // nel riferimento dell'auto (+z avanti)
            if (Math.abs(lx) > 1.15 || Math.abs(lz) > 2.25) continue;
            p.state = 1; p.ux = vx / sp; p.uz = vz / sp; p.tilt = 0.08;
            p.av = Math.min(11, 2.2 + sp * 0.24);
            p.slide = 0; p.sv = Math.min(4.5, sp * 0.16);
            // Semaforo a bandiera: un pezzo solo col perno alla base. Se il braccio (-X locale, lanterna a 2,1 m e 4,1 m
            // d'altezza) cade in avanti si ferma appoggiato sulla lanterna invece di entrare nell'asfalto.
            const d = p.arm ? 2.13 * (p.uz * Math.sin(p.a) - p.ux * Math.cos(p.a)) : 0;
            p.flat = d > 0.1 ? Math.min(FLAT, Math.atan2(4.1, d)) : FLAT;
            active.push(p); broken.push(p); hits++;
          }
        }
      }
      for (let i = active.length - 1; i >= 0; i--) {
        const p = active[i];
        p.av += 14 * Math.sin(Math.max(0.25, p.tilt)) * h;
        p.tilt += p.av * h;
        p.slide += p.sv * h;
        p.sv = Math.max(0, p.sv - 9 * h);
        if (p.tilt >= p.flat) {
          p.tilt = p.flat; p.sv *= 0.35;
          if (Math.abs(p.av) < 0.7) { p.av = 0; p.state = 2; active.splice(i, 1); }
          else p.av = -p.av * 0.25;
        }
        q.setFromAxisAngle(axis.set(p.uz, 0, -p.ux), p.tilt).multiply(qy.setFromAxisAngle(up, p.a));
        pos.set(p.x + p.ux * p.slide, p.y + 0.1 * Math.sin(p.tilt), p.z + p.uz * p.slide);
        p.mesh.setMatrixAt(p.idx, m.compose(pos, q, one));
      }
      return hits;
    },
    /** Rimette in piedi tutti i pali abbattuti (fine gara o ripartenza). */
    reset() {
      if (!broken.length) return;
      for (const p of broken) {
        p.state = 0; p.tilt = 0; p.av = 0; p.slide = 0; p.sv = 0;
        p.mesh.setMatrixAt(p.idx, m.makeRotationY(p.a).setPosition(p.x, p.y, p.z));
      }
      broken.length = 0; active.length = 0;
    },
    broken: () => broken.length,
    total: () => props.length,
  };
}

// Auto in sosta che si spostano negli urti (ticket 45): un corpo statico per auto (creato col permesso di diventare
// dinamico). Quando il giocatore arriva a mezzo metro diventa dinamica (massa 1000 kg contro i 1200 del giocatore: lo
// frena e gli toglie meno salute di un muro, perché il salto di velocità è più piccolo); quando Jolt la mette a dormire
// torna statica dov'è. Al più CAP dinamiche insieme (CPU su mobile): la più vecchia si ferma lì. Tutto nel passo fisso.
// ponytail: solo il giocatore le sveglia; per rivali e traffico restano muri. Ammaccature (dentCar) non fatte.
type Parked = { x: number; y: number; z: number; a: number; hx: number; hz: number; ref: { mesh: THREE.BatchedMesh; idx: number }; shape: number };
function parkedCars(world: any, list: Parked[]) {
  // mondo finto delle verifiche solo grafiche (rete, scatti): niente corpi
  if (!world.bodyInterface) return { step() {}, reset() {}, moved: () => 0, active: () => 0, track: null };
  const J = world.Jolt, bi = world.bodyInterface, { MOVING, NON_MOVING } = world.layers, CAP = 6, G = 20, MASS = 1000;
  const p = new J.RVec3(0, 0, 0), q = new J.Quat(0, 0, 0, 1), zero = new J.Vec3(0, 0, 0);
  const grid = new Map<number, number[]>(), key = (cx: number, cz: number) => (cx + 4096) * 8192 + cz + 4096;
  const ids = list.map((c, i) => {
    p.Set(c.x, c.y, c.z); q.Set(0, Math.sin(c.a / 2), 0, Math.cos(c.a / 2));
    const bcs = new J.BodyCreationSettings(world.boxShape(c.hx, 0.7, c.hz), p, q, J.EMotionType_Static, NON_MOVING);
    bcs.mAllowDynamicOrKinematic = true;
    bcs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
    bcs.mMassPropertiesOverride.mMass = MASS;
    bcs.mFriction = 0.75;
    const body = bi.CreateBody(bcs);
    J.destroy(bcs);
    bi.AddBody(body.GetID(), J.EActivation_DontActivate);
    const k = key(Math.floor(c.x / G), Math.floor(c.z / G));
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
    return body.GetID();
  });
  const active: number[] = [], moved = new Set<number>(), recent: number[] = [], N = 12; // recent: le ultime spostate (replay)
  const m = new THREE.Matrix4(), tq = new THREE.Quaternion(), rq = new THREE.Quaternion(), tp = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), lift = new THREE.Vector3(), col = new THREE.Vector4();
  const freeze = (i: number) => { bi.SetLinearVelocity(ids[i], zero); bi.SetAngularVelocity(ids[i], zero); bi.SetMotionType(ids[i], J.EMotionType_Static, J.EActivation_DontActivate); bi.SetObjectLayer(ids[i], NON_MOVING); };
  const draw = (i: number) => {
    const r = bi.GetRotation(ids[i]);
    tq.set(r.GetX(), r.GetY(), r.GetZ(), r.GetW()); // letti subito: Jolt riusa gli oggetti restituiti
    const b = bi.GetPosition(ids[i]);
    drawAt(i, b.GetX(), b.GetY(), b.GetZ());
  };
  const drawAt = (i: number, x: number, y: number, z: number) => { // tq: rotazione del corpo
    const c = list[i];
    tp.set(x, y, z).sub(lift.set(0, 0.7, 0).applyQuaternion(tq)); // la sagoma poggia 0,7 m sotto il centro (scatola alta 1,4 m a terra)
    c.ref.mesh.setMatrixAt(c.ref.idx, m.compose(tp, tq, one));
    c.ref.mesh.getColorAt(c.ref.idx, col); // w = sagoma·8 + angolo
    const yaw = 2 * Math.atan2(tq.y, tq.w), a = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    c.ref.mesh.setColorAt(c.ref.idx, col.setW(c.shape * 8 + a));
  };
  return {
    /** Passo fisso, prima di Jolt: sveglia le auto in sosta a portata del giocatore, ridisegna quelle che si muovono. */
    step(x: number, y: number, z: number, speed: number) {
      for (let k = active.length - 1; k >= 0; k--) {
        const i = active[k];
        draw(i);
        if (!bi.IsActive(ids[i])) { freeze(i); active.splice(k, 1); } // ferma: Jolt l'ha messa a dormire
      }
      if (speed < 0.5) return;
      const gx = Math.floor(x / G), gz = Math.floor(z / G);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const i of grid.get(key(gx + dx, gz + dz)) ?? []) {
        const c = list[i];
        if (active.includes(i) || Math.abs(c.y - y) > 2.5) continue;
        const b = moved.has(i) ? bi.GetPosition(ids[i]) : null, cx = b ? b.GetX() : c.x, cz = b ? b.GetZ() : c.z;
        if (Math.hypot(cx - x, cz - z) > 2.3 + c.hz + 0.5 + speed / 30) continue; // giocatore ~2,3 m dal centro allo spigolo
        if (active.length >= CAP) freeze(active.shift()!);
        bi.SetObjectLayer(ids[i], MOVING);
        bi.SetMotionType(ids[i], J.EMotionType_Dynamic, J.EActivation_Activate);
        active.push(i); moved.add(i);
        const r = recent.indexOf(i);
        if (r >= 0) recent.splice(r, 1);
        recent.push(i); if (recent.length > N) recent.shift();
      }
    },
    /** Fine gara o ripartenza: tutte di nuovo al loro posto, statiche. */
    reset() {
      for (const i of moved) {
        const c = list[i];
        if (active.includes(i)) freeze(i);
        p.Set(c.x, c.y, c.z); q.Set(0, Math.sin(c.a / 2), 0, Math.cos(c.a / 2));
        bi.SetPositionAndRotation(ids[i], p, q, J.EActivation_DontActivate);
        draw(i);
      }
      moved.clear(); active.length = 0; recent.length = 0;
    },
    /** Replay dello schianto (ticket 39): posa delle ultime auto spostate, [indice, x, y, z, quaternione] ciascuna. */
    track: {
      size: N * 8,
      read(o: Float32Array) {
        o.fill(-1);
        recent.forEach((i, s) => {
          const b = bi.GetPosition(ids[i]);
          o[s * 8] = i; o[s * 8 + 1] = b.GetX(); o[s * 8 + 2] = b.GetY(); o[s * 8 + 3] = b.GetZ();
          const r = bi.GetRotation(ids[i]);
          o[s * 8 + 4] = r.GetX(); o[s * 8 + 5] = r.GetY(); o[s * 8 + 6] = r.GetZ(); o[s * 8 + 7] = r.GetW();
        });
      },
      write(a: Float32Array, b: Float32Array, k: number) {
        for (let s = 0; s < N; s++) {
          const i = a[s * 8];
          if (i < 0) continue;
          let t = s;
          if (b[t * 8] !== i) { t = -1; for (let u = 0; u < N; u++) if (b[u * 8] === i) t = u; }
          const B = t < 0 ? a : b, o = (t < 0 ? s : t) * 8, A = s * 8;
          tq.set(a[A + 4], a[A + 5], a[A + 6], a[A + 7]).slerp(rq.set(B[o + 4], B[o + 5], B[o + 6], B[o + 7]), k);
          drawAt(i, a[A + 1] + (B[o + 1] - a[A + 1]) * k, a[A + 2] + (B[o + 2] - a[A + 2]) * k, a[A + 3] + (B[o + 3] - a[A + 3]) * k);
        }
      },
      end() { for (const i of recent) draw(i); }, // di nuovo dove sono davvero
    },
    moved: () => moved.size,
    active: () => active.length,
  };
}

/** Ogni frame, subito prima del rendering: accende solo le celle entro la loro distanza dalla camera (scalata dal preset
 *  grafico). Con `camera`, nei BatchedMesh senza ombre (perObjectFrustumCulled = false) anche solo le celle nel campo
 *  visivo: three allora non rifà il culling di ogni istanza a ogni frame, né ricarica la texture di indirezione.
 *  Senza camera (pagine di prova) quelle celle restano accese: stessa immagine, solo più lavoro per la GPU. */
const frustum = new THREE.Frustum(), viewProj = new THREE.Matrix4(), cellSphere = new THREE.Sphere();
export function cullCity(p: THREE.Vector3, scale = 1, camera?: THREE.Camera) {
  if (camera) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  }
  for (const k of cullBatches) {
    const show = k.c.distanceTo(p) < k.r * scale
      && (!camera || k.bm.perObjectFrustumCulled || frustum.intersectsSphere(cellSphere.set(k.fc, k.br)));
    if (show === k.vis) continue;
    k.vis = show;
    for (const id of k.ids) k.bm.setVisibleAt(id, show);
  }
  veg?.update(p, scale, camera && frustum);
}

// Monumenti del porto: la Torre di Ligny è un modello (landmarks.ts); qui il Castello della Colombaia sul suo isolotto
// (in OSM è una relazione, non un edificio: torre ottagonale sopra il bastione, forme semplici dalle foto).
const LIGNY: Pt = [-2461, -36], COLOMBAIA: Pt = [-2551, 862];

function battlements(pts: Pt[], h: number) {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, bz - az);
    for (let s = 0.6; s < l - 0.4; s += 1.8)
      out.push(new THREE.BoxGeometry(0.9, 1, 0.6).rotateY(Math.atan2(bx - ax, bz - az)).translate(ax + ((bx - ax) * s) / l, h + 0.5, az + ((bz - az) * s) / l).toNonIndexed());
  }
  return mergeGeometries(out)!;
}

function landmarks() {
  const [x, z] = COLOMBAIA;
  const fort = new THREE.CylinderGeometry(24, 26, 8, 8).translate(x, 4, z).toNonIndexed();
  const tower = new THREE.CylinderGeometry(6.5, 7.2, 24, 8).rotateY(Math.PI / 8).translate(x + 4, 8 + 12, z - 2).toNonIndexed();
  const ring: Pt[] = Array.from({ length: 8 }, (_, i) => [x + 4 + Math.cos(i * Math.PI / 4) * 6.3, z - 2 + Math.sin(i * Math.PI / 4) * 6.3]);
  const ringFort: Pt[] = Array.from({ length: 8 }, (_, i) => [x + Math.cos(i * Math.PI / 4 + Math.PI / 8) * 23.5, z + Math.sin(i * Math.PI / 4 + Math.PI / 8) * 23.5]);
  const geo = mergeGeometries([fort, tower, battlements(ring, 32), battlements(ringFort, 8)])!;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#cdb084', roughness: 0.95, flatShading: true }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Tetto a falde per il borgo di Erice (ticket 17):
// - poligoni convessi allungati: padiglione con linea di colmo (4 falde);
// - poligoni stellati attorno al baricentro: padiglione a piramide;
// - poligoni concavi (L, U, corti): tetto a una falda inclinata + timpani in pietra chiusi fino alla gronda.
function pitchedRoof(pts: Pt[], yTop: number, depth: number): THREE.BufferGeometry | null {
  const n = pts.length;
  if (n < 3) return null;
  let area2 = 0;
  for (let i = 0; i < n; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n]; area2 += ax * bz - bx * az; }
  if (Math.abs(area2) < 4) return null;
  const P = area2 < 0 ? pts : [...pts].reverse(); // CCW guardando da +y

  // Asse principale lungo il lato più lungo per orientare il colmo o la falda.
  let ux = 1, uz = 0, bestL = 0;
  for (let i = 0; i < n; i++) {
    const dx = P[(i + 1) % n][0] - P[i][0], dz = P[(i + 1) % n][1] - P[i][1], l = Math.hypot(dx, dz);
    if (l > bestL) { bestL = l; ux = dx / l; uz = dz / l; }
  }
  const vx = -uz, vz = ux;
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity, cx = 0, cz = 0;
  for (const [x, z] of P) {
    const u = x * ux + z * uz, v = x * vx + z * vz;
    if (u < uMin) uMin = u; if (u > uMax) uMax = u;
    if (v < vMin) vMin = v; if (v > vMax) vMax = v;
    cx += x; cz += z;
  }
  cx /= n; cz /= n;
  const L = uMax - uMin, W = vMax - vMin;
  if (L < 1.5 || W < 1.5) return null;
  const uMid = (uMin + uMax) / 2, vMid = (vMin + vMax) / 2;

  const pos: number[] = [], uvs: number[] = [];
  const pushUp = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, px: number, py: number, pz: number) => {
    if ((bx - ax) * (pz - az) - (bz - az) * (px - ax) > 0) pos.push(ax, ay, az, px, py, pz, bx, by, bz);
    else pos.push(ax, ay, az, bx, by, bz, px, py, pz);
    uvs.push(0, 0, 0, 0, 0, 0);
  };

  let convex = true, star = true;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 1e-4) convex = false;
    if ((b[0] - a[0]) * (cz - a[1]) - (b[1] - a[1]) * (cx - a[0]) >= -1e-4) star = false;
  }

  const rise = Math.min(2.5, Math.max(1.0, Math.min(L, W) * 0.22));
  const halfR = Math.max(0.25, (L - W * 0.85) * 0.5);
  const r0: Pt = [ux * (uMid - halfR) + vx * vMid, uz * (uMid - halfR) + vz * vMid];
  const r1: Pt = [ux * (uMid + halfR) + vx * vMid, uz * (uMid + halfR) + vz * vMid];

  if (convex && L > W * 1.15 && inPoly(r0, P) && inPoly(r1, P)) {
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n];
      const uA = a[0] * ux + a[1] * uz, uB = b[0] * ux + b[1] * uz;
      if (uA <= uMid && uB <= uMid) pushUp(a[0], yTop, a[1], b[0], yTop, b[1], r0[0], yTop + rise, r0[1]);
      else if (uA >= uMid && uB >= uMid) pushUp(a[0], yTop, a[1], b[0], yTop, b[1], r1[0], yTop + rise, r1[1]);
      else if (uA < uB) {
        pushUp(a[0], yTop, a[1], b[0], yTop, b[1], r1[0], yTop + rise, r1[1]);
        pushUp(a[0], yTop, a[1], r1[0], yTop + rise, r1[1], r0[0], yTop + rise, r0[1]);
      } else {
        pushUp(a[0], yTop, a[1], b[0], yTop, b[1], r0[0], yTop + rise, r0[1]);
        pushUp(a[0], yTop, a[1], r0[0], yTop + rise, r0[1], r1[0], yTop + rise, r1[1]);
      }
    }
  } else if (star) {
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n];
      pushUp(a[0], yTop, a[1], b[0], yTop, b[1], cx, yTop + rise, cz);
    }
  } else {
    const riseShed = Math.min(3.2, Math.max(1.2, W * 0.2));
    const dy = (p: Pt) => 0.04 + ((p[0] * vx + p[1] * vz - vMin) / W) * riseShed;
    const tris = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, -z)), []);
    for (const [ia, ib, ic] of tris) {
      const a = P[ia], b = P[ib], c = P[ic];
      pushUp(a[0], yTop + dy(a), a[1], b[0], yTop + dy(b), b[1], c[0], yTop + dy(c), c[1]);
    }
    let uAcc = 0;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const da = dy(a), db = dy(b);
      pos.push(a[0], yTop, a[1], b[0], yTop, b[1], b[0], yTop + db, b[1]);
      uvs.push(uAcc, 1 - depth, uAcc + l, 1 - depth, uAcc + l, 1 - (depth + db));
      pos.push(a[0], yTop, a[1], b[0], yTop + db, b[1], a[0], yTop + da, a[1]);
      uvs.push(uAcc, 1 - depth, uAcc + l, 1 - (depth + db), uAcc, 1 - (depth + da));
      uAcc += l;
    }
  }

  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

function segDist(x: number, z: number, [ax, az]: Pt, [bx, bz]: Pt) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

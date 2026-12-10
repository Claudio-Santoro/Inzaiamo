// Facciate procedurali per quartiere, negozi reali con interior mapping e tetti in coppi (TSL, ticket 17 + Milestone 2):
// - zone 0 (Via Fardella / città nuova): palazzine anni '50-'70, vetrine negozi con interior mapping e fascia insegna,
//   farmacie con croce verde emissiva, balconi continui, persiane aperte/socchiuse/chiuse;
// - zone 1 (Centro storico di Trapani): tufo dorato, marcapiano in pietra chiara, portoni ad arco e botteghe storiche,
//   cornici finestre, mensole e balconcini in ferro battuto;
// - zone 2 (Borgo medievale di Erice): conci di pietra calcarea, portoni in legno, botteghe tipiche, tetti in coppi;
// - zone 3 (Casa Santa): palazzine residenziali mediterranee con intonaci caldi, negozi solo dove presenti o su viali.
// ExtrudeGeometry dà alle pareti uv = (coordinata orizzontale in metri, 1 - altezza dalla base in metri).
import * as THREE from 'three/webgpu';
import {
  attribute, uv, float, vec2, vec3, color, floor, fract, sin, dot, step, mix, abs,
  normalLocal, normalWorld, positionWorld, cameraPosition, distance, smoothstep, max, min,
  normalize, mx_noise_float, uniform, pow,
} from 'three/tsl';
import { wetness } from './ground';

/** Intensità luci notturne nelle finestre e negozi (0 = giorno, 0.45 = tramonto, 1 = sera/notte). */
export const nightMix = uniform(0);

type N = any; // nodi TSL: i tipi di three/tsl non aiutano qui
const rnd = (v: N) => fract(sin(dot(v, vec2(12.9898, 78.233))).mul(43758.5453));
const inside = (p: N, x0: N, x1: N, y0: N, y1: N) =>
  step(x0, p.x).mul(step(p.x, x1)).mul(step(y0, p.y)).mul(step(p.y, y1));
const eqInt = (x: N, v: number | N) => step(float(v).sub(0.5), x).mul(step(x, float(v).add(0.5)));

/** Codifica compatta categoria negozio OSM + tipologia edificio in un solo float per vertice (`bmeta`). */
export function encodeBuildingMeta(shop?: string, kind?: string): number {
  const s = shop === 'b' || shop === 'r' ? 1
    : shop === 'w' ? 2
    : shop === 'a' ? 3
    : shop === 'f' ? 6 // ticket 47: la croce sulle vetrine andava su ogni campata dell'edificio (file di farmacie); ora la farmacia è solo l'insegna 3D di urbanProps
    : shop === 'o' ? 5
    : shop === 'g' ? 6
    : 0;
  const k = kind === 'c' ? 1
    : kind === 't' || kind === 'h' || kind === 'v' ? 2
    : kind === 'd' ? 3
    : 0;
  return s + k * 10;
}

/** Materiale degli edifici: vuole `color` (intonaco), `bh` (altezza), `seed` (zona + seme; <0 = monumento) e `bmeta` (negozio/tipo OSM). */
export function facadeMaterial() {
  const base = attribute('color', 'vec3');
  // `gnd`: di quanto il terreno più alto di questa parete sta sopra l'angolo più basso del lotto. Sul pendio la base è
  // sotto l'angolo più basso, e i piani contati da lì finivano sotto terra a monte: ora si contano da `gnd` (a valle resta
  // un basamento pieno).
  const gnd = attribute('gnd', 'float');
  const bh = attribute('bh', 'float').sub(gnd);
  const seed = attribute('seed', 'float');
  const bmeta = attribute('bmeta', 'float');

  const h = float(1).sub(uv().y).sub(gnd), u = uv().x; // metri: altezza dal terreno della parete e posizione lungo la parete
  const wall = step(abs(normalLocal.y), 0.5);
  const pitched = step(0.5, normalLocal.y).mul(step(normalLocal.y, 0.9992));

  // Zona codificata nella parte intera di seed: 0 Fardella, 1 Centro storico, 2 Erice, 3 Casa Santa.
  const zone = floor(max(float(0), seed));
  const isFardella = step(zone, 0.5);
  const isCentro = step(0.5, zone).mul(step(zone, 1.5));
  const isBorgo = step(1.5, zone).mul(step(zone, 2.5));
  const isCasa = step(2.5, zone);
  const id = floor(fract(max(float(0), seed)).mul(97).add(0.5)); // intero stabile 0..97 per edificio

  // Decodifica bmeta: bldKind (0 res, 1 comm, 2 storico/civico, 3 villetta) e explicitShop (0..6)
  const bldKind = floor(bmeta.div(10).add(0.01));
  const explicitShop = bmeta.sub(bldKind.mul(10));
  const isComm = eqInt(bldKind, 1);
  const isFormal = eqInt(bldKind, 2);
  const isVilla = eqInt(bldKind, 3);
  const hasExplicitShop = step(0.5, explicitShop);

  // Passo dei piani e delle campate per quartiere: centro storico più slanciato, Erice più raccolto.
  const FLOOR = mix(mix(float(3.25), float(3.55), isCentro), mix(float(3.0), float(3.15), isCasa), max(isBorgo, isCasa));
  const BAY = mix(mix(float(3.65), float(3.20), isCentro), mix(float(3.1), float(3.55), isCasa), max(isBorgo, isCasa));

  const level = floor(h.div(FLOOR)), bay = floor(u.div(BAY));
  const p = vec2(fract(u.div(BAY)).mul(BAY), fract(h.div(FLOOR)).mul(FLOOR));
  const r = rnd(vec2(bay.add(id.mul(31)), level.add(id)));
  const rBay = rnd(vec2(bay.add(id.mul(13)), id.mul(5).add(7)));
  const top = floor(bh.sub(FLOOR.mul(0.92)).div(FLOOR));
  const ground = step(level, 0.5).mul(step(-0.5, level)); // sotto il suolo della parete (basamento a valle): niente piano terra
  const upper = step(1, level).mul(step(level, top));
  const isAttic = eqInt(level, top).mul(step(2.5, top));

  // Vettore vista nel riferimento locale della facciata per interior mapping (parallasse reale 3D nelle vetrine/stanze).
  const distCam = distance(positionWorld, cameraPosition);
  const distFade = float(1).sub(smoothstep(90, 420, distCam));
  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const nW = normalize(normalWorld);
  const wallTan = normalize(vec3(nW.z.negate(), float(0), nW.x).add(vec3(1e-4, 0, 0)));
  const vDotN = max(float(0.24), abs(dot(viewDir, nW)));
  const vTan = dot(viewDir, wallTan).div(vDotN).clamp(-2.0, 2.0);
  const vUp = viewDir.y.div(vDotN).clamp(-1.4, 1.4);
  const fresnel = pow(float(1).sub(vDotN).clamp(0, 1), 3.0);

  // Intonaco invecchiato siciliano: grana fine, macchie d'umidità, colature verticali sotto cornicioni/davanzali e lieve variazione per piano.
  const blotch = mx_noise_float(positionWorld.mul(0.16));
  const streak = mx_noise_float(vec3(positionWorld.x.mul(1.1), positionWorld.y.mul(0.22), positionWorld.z.mul(1.1)));
  const grain = mx_noise_float(positionWorld.mul(1.85)).mul(0.45).add(blotch.mul(0.35)).add(streak.mul(0.20));
  const floorVar = float(1).add(rnd(vec2(level, id.mul(3))).sub(0.5).mul(0.055));
  let wallCol: N = base.mul(floorVar).mul(float(1).add(grain.mul(0.11).mul(distFade)));
  // Ticket 32 (foto di Via Fardella, Casa Santa, Mura di Tramontana): l'intonaco vero è a chiazze, si scrosta mostrando
  // l'arriccio grigio, ha l'umidità di risalita alla base (bordo frastagliato) e colature scure sotto i davanzali.
  // Tutto da rumore nel mondo, solo vicino (distFade): lontano resta il colore pieno, che legge meglio.
  const isPlaster = float(1).sub(isBorgo);
  const mottle = mx_noise_float(positionWorld.mul(vec3(0.33, 0.22, 0.33)).add(id));
  wallCol = wallCol.mul(float(1).add(mottle.mul(0.10).mul(distFade))).add(vec3(0.012, 0.006, -0.01).mul(mottle).mul(distFade));
  const flakeN = mx_noise_float(positionWorld.mul(0.9).add(vec3(id, 3.1, id))).add(mottle.mul(0.6));
  // Scrostature: rare sulle palazzine nuove, frequenti nel centro storico e nei primi 4 m (salsedine, umidità).
  const flakeAmt = mix(float(0.62), float(0.42), isCentro).sub(float(1).sub(smoothstep(1, 4, h)).mul(0.14));
  const flake = smoothstep(flakeAmt, flakeAmt.add(0.025), flakeN).mul(isPlaster).mul(distFade);
  const flakeRim = smoothstep(flakeAmt.sub(0.03), flakeAmt, flakeN).sub(flake).max(0).mul(isPlaster).mul(distFade);
  wallCol = mix(wallCol, mix(wallCol, color('#bdb6a8'), 0.6).mul(float(0.94).add(grain.mul(0.1))), flake.mul(0.8));
  wallCol = wallCol.mul(float(1).sub(flakeRim.mul(0.07)));
  const dampTop = float(0.55).add(mx_noise_float(vec3(u.mul(0.7), id, float(1.7))).mul(0.9)).add(mx_noise_float(vec3(u.mul(3.1), id, float(5.3))).mul(0.18));
  const damp = float(1).sub(smoothstep(dampTop.sub(0.12), dampTop, h));
  wallCol = mix(wallCol, wallCol.mul(vec3(0.74, 0.73, 0.70)), damp.mul(isPlaster).mul(0.85));

  // Attico leggermente differenziato sulle palazzine moderne di Via Fardella
  wallCol = mix(wallCol, wallCol.mul(0.94).add(vec3(0.025, 0.022, 0.018)), isAttic.mul(isFardella).mul(0.65));

  // Zoccolo in pietra, fascia marcapiano, cornicione sporgente simulato (luce + ombra di sottogronda).
  const plinthH = mix(float(0.45), float(0.72), max(isCentro, isFormal));
  const corniceH = mix(float(0.48), float(0.64), max(isCentro, isFormal));
  const cornice = step(bh.sub(corniceH), h);
  const corniceShade = step(bh.sub(corniceH.add(0.28)), h).mul(float(1).sub(cornice));
  const marcapiano = max(isCentro, isFormal).mul(upper).mul(inside(p, float(0), BAY, float(0), float(0.18)));
  const groundBand = ground.mul(float(1).sub(isBorgo)).mul(inside(p, float(0), BAY, FLOOR.sub(0.24), FLOOR));

  // --- PIANO TERRA: negozi reali da OSM + fallback coerente per quartiere ---
  // Categoria negozio (1 bar/caffè, 2 abbigliamento, 3 alimentari/panificio, 4 farmacia SOLO OSM, 5 banche/uffici, 6 altri).
  const autoCat = float(1).add(floor(fract(id.mul(0.37).add(bay.mul(0.19))).mul(5))); // 1..5 -> rimappa 4 in 6 così farmacia resta solo reale OSM
  const fallbackCat = mix(autoCat, float(6), eqInt(autoCat, 4));
  const shopCat = mix(fallbackCat, explicitShop, hasExplicitShop);

  // Dove compaiono i negozi: sempre se taggati OSM (`hasExplicitShop`) o commerciali (`isComm`), ~74% su Fardella, ~34% botteghe centro storico, ~20% Casa Santa (mai villette).
  const zoneShopProb = mix(
    mix(step(24, id), step(64, id), isCentro),
    mix(float(0), step(78, id), isCasa),
    max(isBorgo, isCasa),
  );
  const bldHasShop = max(hasExplicitShop, max(isComm, zoneShopProb.mul(float(1).sub(isVilla)).mul(float(1).sub(isFormal)))).min(1);
  // Nelle palazzine commerciali: 1 campata su ~4 è il portone condominiale, le altre sono vetrine negozi!
  const isEntranceBay = step(0.80, rBay).mul(float(1).sub(isComm));
  const bayIsShop = ground.mul(bldHasShop).mul(float(1).sub(isEntranceBay));

  // Geometria vetrina (rettangolare a Fardella/Casa Santa, ad arco in Centro Storico, portale in pietra a Erice)
  const shX0 = float(0.32), shX1 = BAY.sub(0.32);
  const shFascia = bayIsShop.mul(float(1).sub(isCentro)).mul(float(1).sub(isBorgo))
    .mul(inside(p, shX0.sub(0.06), shX1.add(0.06), float(2.44), float(2.96)));
  const shGlassRect = bayIsShop.mul(float(1).sub(isCentro)).mul(float(1).sub(isBorgo))
    .mul(inside(p, shX0, shX1, float(0.18), float(2.38)));
  const shFrameRect = bayIsShop.mul(float(1).sub(isCentro)).mul(float(1).sub(isBorgo))
    .mul(inside(p, shX0.sub(0.08), shX1.add(0.08), float(0.0), float(2.44))).mul(float(1).sub(shGlassRect));

  // Archi del Centro Storico (portoni e botteghe ad arco)
  const archX = p.x.sub(BAY.mul(0.5)).div(0.92);
  const archY = max(float(0), p.y.sub(2.08)).div(0.82);
  const archR2 = archX.mul(archX).add(archY.mul(archY));
  const archIn = step(archR2, float(1)).mul(step(float(0.08), p.y));
  const archRim = step(archR2, float(1.30)).mul(float(1).sub(archIn)).mul(step(float(0.08), p.y));
  const centroPortal = ground.mul(isCentro).mul(archIn);
  const centroBottega = centroPortal.mul(bldHasShop).mul(float(1).sub(isEntranceBay));
  const centroDoor = centroPortal.mul(float(1).sub(centroBottega));
  const portalFrame = ground.mul(isCentro).mul(archRim);

  // Botteghe e portoni a Erice / portoni condominiali / residenziali
  const ericeShop = bayIsShop.mul(isBorgo).mul(inside(p, float(0.52), BAY.sub(0.52), float(0.14), float(2.26)));
  const resDoor = ground.mul(float(1).sub(isCentro)).mul(float(1).sub(bayIsShop)).mul(step(0.50, rBay))
    .mul(inside(p, BAY.mul(0.5).sub(0.58), BAY.mul(0.5).add(0.58), float(0.0), float(2.32)));
  const resDoorFrame = ground.mul(float(1).sub(isCentro)).mul(float(1).sub(bayIsShop)).mul(step(0.50, rBay))
    .mul(inside(p, BAY.mul(0.5).sub(0.70), BAY.mul(0.5).add(0.70), float(0.0), float(2.44))).mul(float(1).sub(resDoor));

  const shopWindow = max(shGlassRect, max(centroBottega, ericeShop));
  // Alcune vetrine hanno la saracinesca abbassata (~24% di giorno, ~32% di sera; mai le farmacie né i bar/ristoranti aperti di sera!)
  const isBarOrRest = eqInt(shopCat, 1);
  const isPharmacy = eqInt(shopCat, 4);
  const isClothes = eqInt(shopCat, 2);
  const isFood = eqInt(shopCat, 3);
  const isOffice = eqInt(shopCat, 5);
  const canClose = float(1).sub(isPharmacy).mul(float(1).sub(isBarOrRest.mul(0.75)));
  const shopClosed = shopWindow.mul(canClose).mul(step(0.76, r));
  const shopOpen = shopWindow.mul(float(1).sub(shopClosed));

  // --- INTERIOR MAPPING PROCEDURALE PER LE VETRINE APERTE ---
  const su = p.x.sub(shX0).div(shX1.sub(shX0)).clamp(0, 1);
  const sv = p.y.sub(0.18).div(2.20).clamp(0, 1);
  // Parallasse nella stanza (profondità finta ~1.4 m): sposta parete di fondo, soffitto e bancone in base all'angolo di vista
  const depthU = su.sub(vTan.mul(0.48));
  const depthV = sv.sub(vUp.mul(0.40));
  const hitCeiling = smoothstep(0.82, 0.96, depthV);
  const hitFloor = float(1).sub(smoothstep(0.06, 0.22, depthV));
  const hitSide = max(float(1).sub(smoothstep(0.0, 0.14, depthU)), smoothstep(0.86, 1.0, depthU));
  const backU = depthU.clamp(0, 1), backV = depthV.clamp(0, 1);

  // Arredo interno finto distinto per categoria: scaffali orizzontali, banconi, colonne espositori, faretti a soffitto
  const shelves = smoothstep(0.42, 0.60, fract(backV.mul(5.0))).mul(float(1).sub(hitCeiling)).mul(float(1).sub(hitFloor));
  const racks = smoothstep(0.68, 0.84, fract(backU.mul(4.0).add(id.mul(0.13)))).mul(smoothstep(0.18, 0.78, backV));
  const counter = step(backV, 0.34).mul(float(1).sub(hitFloor));
  const spotPool = smoothstep(0.55, 0.0, abs(fract(backU.mul(2.5)).sub(0.5))).mul(hitCeiling);

  // Palette interna per categoria reale
  let intTint: N = color('#ffdfa6'); // default warm retail
  intTint = mix(intTint, color('#ffb352'), isBarOrRest);   // bar/ristorante: ambra caldo
  intTint = mix(intTint, color('#fff4e0'), isClothes);     // boutique/abbigliamento: luce bianca calda da vetrina
  intTint = mix(intTint, color('#ffd27d'), isFood);        // panificio/alimentari: dorato caldo
  intTint = mix(intTint, color('#d4fff0'), isPharmacy);    // farmacia: bianco-menta clinico brillante
  intTint = mix(intTint, color('#cde0f8'), isOffice);      // banca/uffici: luce fredda da ufficio

  const backWall = intTint.mul(float(0.62).add(shelves.mul(0.24)).sub(racks.mul(0.22)));
  let interiorCol: N = mix(backWall, intTint.mul(0.42), counter);
  interiorCol = mix(interiorCol, intTint.mul(0.52), hitSide.mul(0.65));
  interiorCol = mix(interiorCol, intTint.mul(0.32), hitFloor);
  interiorCol = mix(interiorCol, intTint.mul(1.15).add(vec3(0.22, 0.20, 0.16).mul(spotPool)), hitCeiling);

  // Riflesso del cielo sul vetro di giorno + montanti metallici della vetrina
  const skyRefl = mix(color('#6b95b8'), color('#152642'), nightMix);
  const transom = inside(p, shX0, shX1, float(1.92), float(1.99));
  const vBar = step(abs(p.x.sub(BAY.mul(0.5))), float(0.032)).mul(shopOpen);
  const shopMetalFrame = max(transom, vBar).mul(shopOpen);

  // Di giorno il vetro lascia intravedere l'interno scuro con forte riflesso Fresnel; di sera esplode la luce interna calda!
  const dayShopCol = mix(interiorCol.mul(0.32), skyRefl, float(0.32).add(fresnel.mul(0.52)).clamp(0, 0.85));
  const nightShopCol = mix(interiorCol.mul(0.85), skyRefl, fresnel.mul(0.22));
  let shopOpenCol: N = mix(dayShopCol, nightShopCol, nightMix);
  shopOpenCol = mix(shopOpenCol, color('#25282c'), shopMetalFrame);

  // Croce verde emissiva della FARMACIA (sia sulla fascia insegna sia in angolo vetrina: inconfondibile!)
  const crossU = p.x.sub(shX1.sub(0.38)).div(0.32); // centrata vicino al lato destro della fascia
  const crossV = p.y.sub(2.70).div(0.24);
  const crossH = step(abs(crossU), float(0.85)).mul(step(abs(crossV), float(0.28)));
  const crossW = step(abs(crossU), float(0.28)).mul(step(abs(crossV), float(0.85)));
  const pharmCross = isPharmacy.mul(bayIsShop).mul(max(crossH, crossW));
  // Anche in Centro Storico (arco senza fascia rettangolare): croce verde in alto accanto all'arco
  const crossCentroU = p.x.sub(BAY.mul(0.5).add(0.96)).div(0.24);
  const crossCentroV = p.y.sub(2.45).div(0.24);
  const pharmCrossCentro = isPharmacy.mul(isCentro).mul(ground).mul(max(
    step(abs(crossCentroU), float(0.85)).mul(step(abs(crossCentroV), float(0.28))),
    step(abs(crossCentroU), float(0.28)).mul(step(abs(crossCentroV), float(0.85))),
  ));
  const anyPharmCross = max(pharmCross, pharmCrossCentro).min(1);

  // Fascia insegna sopra la vetrina (colorata per categoria reale + finte lettere luminose di sera)
  let fasciaBg: N = color('#26384d');
  fasciaBg = mix(fasciaBg, color('#6e2422'), isBarOrRest);   // bordeaux/terracotta bar & caffè
  fasciaBg = mix(fasciaBg, color('#1f2430'), isClothes);     // blu notte / antracite boutique
  fasciaBg = mix(fasciaBg, color('#4f5c30'), isFood);        // verde oliva / panificio
  fasciaBg = mix(fasciaBg, color('#eef5f1'), isPharmacy);    // bianco farmacia
  fasciaBg = mix(fasciaBg, color('#1c3963'), isOffice);      // blu banca/uffici
  const letterBand = inside(p, shX0.add(0.28), shX1.sub(0.55), float(2.58), float(2.82));
  const letterGlyph = letterBand.mul(step(0.38, rnd(vec2(floor(p.x.mul(7.5)), id.add(bay)))));
  const fasciaTextCol = mix(color('#f7efe0'), color('#148c46'), isPharmacy);
  const fasciaCol = mix(fasciaBg, fasciaTextCol, letterGlyph.mul(0.85));

  // Saracinesca metallica ondulata per negozi chiusi
  const roll = color('#7e8284').mul(float(0.76).add(step(0.5, fract(p.y.mul(8.5))).mul(0.24))).mul(float(0.92).add(blotch.mul(0.12)));

  // Portoni in legno con specchiature / borchie
  const doorPanel = step(0.18, fract(p.x.mul(2.4))).mul(step(fract(p.x.mul(2.4)), 0.82))
    .mul(step(0.15, fract(p.y.mul(1.25))).mul(step(fract(p.y.mul(1.25)), 0.85)));
  const woodCol = mix(color('#3b271a'), color('#513624'), doorPanel.mul(0.7)).mul(float(0.92).add(rBay.mul(0.16)));

  const plinth = step(h, plinthH).mul(float(1).sub(shopWindow)).mul(float(1).sub(centroPortal)).mul(float(1).sub(resDoor)).mul(float(1).sub(shFrameRect));

  // --- BALCONI DIFFERENZIATI PER QUARTIERE ---
  const balcProb = mix(mix(float(70), float(78), isCentro), float(46), isCasa);
  const balcBld = step(id, balcProb).mul(float(1).sub(isBorgo)).mul(float(1).sub(isVilla.mul(0.5)));
  const r2 = rnd(vec2(bay.add(id.mul(7)), level.mul(3).add(id)));
  const r2up = rnd(vec2(bay.add(id.mul(7)), level.add(1).mul(3).add(id)));
  const balcThresh = mix(float(0.32), float(0.28), isCentro);
  const balc = upper.mul(balcBld).mul(step(balcThresh, r2));
  const balcAbove = step(1, level.add(1)).mul(step(level.add(1), top)).mul(balcBld).mul(step(balcThresh, r2up));
  // Balconi lunghi a Fardella (su alcune palazzine continui quasi su tutta la campata), balconcini scolpiti su mensole in Centro
  const longBalc = isFardella.mul(step(48, id));
  const bx0 = mix(mix(float(0.42), float(0.08), longBalc), BAY.mul(0.5).sub(0.88), isCentro);
  const bx1 = mix(mix(BAY.sub(0.42), BAY.sub(0.08), longBalc), BAY.mul(0.5).add(0.88), isCentro);
  const slab = balc.mul(inside(p, bx0, bx1, float(0), float(0.20)));
  const rail = balc.mul(inside(p, bx0, bx1, float(0.20), float(1.14)));
  const railBar = rail.mul(step(0.66, fract(p.x.mul(7.8))).add(step(1.06, p.y)).add(step(p.y, 0.27)).min(1));
  // Mensole in pietra sotto i balconi del centro storico + ombra portata della soletta del piano superiore
  const corbelL = balcAbove.mul(isCentro).mul(inside(p, bx0.add(0.08), bx0.add(0.24), FLOOR.sub(0.42), FLOOR));
  const corbelR = balcAbove.mul(isCentro).mul(inside(p, bx1.sub(0.24), bx1.sub(0.08), FLOOR.sub(0.42), FLOOR));
  const corbels = max(corbelL, corbelR);
  const slabShade = balcAbove.mul(inside(p, bx0, bx1, FLOOR.sub(0.52), FLOOR));

  // --- FINESTRE CON STIPITI, PERSIANE APERTE / SOCCHIUSE / CHIUSE E INTERNI NOTTURNI ---
  const winHalf = mix(mix(float(0.64), float(0.54), isCentro), float(0.48), isBorgo);
  const wx0 = BAY.mul(0.5).sub(winHalf), wx1 = BAY.mul(0.5).add(winHalf);
  const wy0 = mix(mix(float(0.85), float(0.95), isBorgo), float(0.20), balc);
  const wy1 = mix(mix(float(2.60), float(2.76), isCentro), float(2.26), isBorgo);
  const groundWin = ground.mul(float(1).sub(bayIsShop)).mul(float(1).sub(isCentro)).mul(float(1).sub(resDoor));
  const winMask = upper.add(groundWin).min(1);
  const win = winMask.mul(inside(p, wx0, wx1, wy0, wy1));
  const winReveal = win.mul(float(1).sub(inside(p, wx0.add(0.07), wx1.sub(0.07), wy0.add(0.06), wy1.sub(0.12))));
  const winFrame = winMask.mul(inside(p, wx0.sub(0.11), wx1.add(0.11), wy0.sub(0.09), wy1.add(0.15))).mul(float(1).sub(win));
  const sill = upper.mul(float(1).sub(balc)).mul(inside(p, wx0.sub(0.15), wx1.add(0.15), wy0.sub(0.15), wy0));

  // Colature sotto i davanzali (ticket 32): striscia scura che sfuma verso il basso, a righe verticali irregolari.
  const dripLen = float(0.9).add(r.mul(0.9));
  const drip = upper.mul(float(1).sub(balc)).mul(isPlaster).mul(inside(p, wx0.sub(0.05), wx1.add(0.05), wy0.sub(0.15).sub(dripLen), wy0.sub(0.15)))
    .mul(smoothstep(wy0.sub(0.15).sub(dripLen), wy0.sub(0.15), p.y))
    .mul(smoothstep(-0.1, 0.35, mx_noise_float(vec2(positionWorld.x.add(positionWorld.z).mul(4.2), id))));
  // Condizionatori sulle palazzine moderne (Fardella, Casa Santa): scatola chiara con griglia accanto a ~1 finestra su 6.
  const acOn = upper.mul(max(isFardella, isCasa)).mul(step(0.83, rnd(vec2(bay.add(id.mul(3)), level.mul(5).add(1)))));
  const acX0 = wx1.add(0.18), acY0 = wy0.add(0.05);
  const ac = acOn.mul(inside(p, acX0, acX0.add(0.78), acY0, acY0.add(0.55)));
  const acGrill = ac.mul(step(0.5, fract(p.y.mul(16)))).mul(step(p.x, acX0.add(0.5)));
  const acShade = acOn.mul(inside(p, acX0.add(0.04), acX0.add(0.82), acY0.sub(0.12), acY0));

  // Stati delle persiane con variazione naturale per piano e campata:
  // - open (r < 0.34): ante ripiegate lateralmente sul muro fuori dalla finestra!
  // - ajar (0.34 <= r < 0.56): un'anta chiusa (metà sinistra o destra) e metà vetro visibile!
  // - closed (r >= 0.56): entrambe le ante chiuse con fessura centrale e lamelle!
  const shStateOpen = step(r, 0.34);
  const shStateAjar = step(0.34, r).mul(step(r, 0.56));
  const shStateClosed = step(0.56, r);
  const sideFlip = step(0.45, r); // quale anta resta chiusa quando socchiusa
  const inLeftHalf = step(p.x, BAY.mul(0.5));
  const ajarCovered = shStateAjar.mul(mix(inLeftHalf, float(1).sub(inLeftHalf), sideFlip));
  const shutterInside = win.mul(max(shStateClosed, ajarCovered));
  const glassInside = win.mul(float(1).sub(max(shStateClosed, ajarCovered)));

  // Ante aperte addossate al muro ai lati della finestra (solo dove c'è spazio e non si sovrappongono)
  const leafW = winHalf.mul(0.68);
  const extLeafL = winMask.mul(max(shStateOpen, shStateAjar.mul(sideFlip))).mul(inside(p, wx0.sub(leafW), wx0.sub(0.03), wy0, wy1));
  const extLeafR = winMask.mul(max(shStateOpen, shStateAjar.mul(float(1).sub(sideFlip)))).mul(inside(p, wx1.add(0.03), wx1.add(leafW), wy0, wy1));
  const extShutter = max(extLeafL, extLeafR).mul(float(1).sub(isBorgo));

  // Palette persiane alla siciliana (verde bottiglia, marrone legno, grigio-azzurro storico, antracite)
  const shGreen = mix(color('#446442'), color('#314f37'), isCentro);
  const shBrown = mix(color('#69462f'), color('#4b3120'), max(isCentro, isBorgo));
  const shSlate = color('#4b5f69');
  let shutter: N = mix(shGreen, shBrown, step(52, id));
  shutter = mix(shutter, shSlate, isCentro.mul(step(76, id)));
  shutter = mix(shutter, color('#483120'), isBorgo);
  const louver = float(0.76).add(step(0.5, fract(p.y.mul(14.5))).mul(0.24));
  const seam = step(abs(p.x.sub(BAY.mul(0.5))), float(0.024));
  const shutterCol = shutter.mul(louver).mul(float(0.88).add(r.mul(0.22))).mul(mix(float(1), float(0.58), seam));

  // Vetro finestre residenziali: riflesso cielo di giorno + telaio interno bianco/legno + profondità stanza di sera
  const wu = p.x.sub(wx0).div(wx1.sub(wx0)).clamp(0, 1);
  const wv = p.y.sub(wy0).div(wy1.sub(wy0)).clamp(0, 1);
  const wCasement = max(
    step(abs(wu.sub(0.5)), float(0.045)),
    max(step(wu, 0.06), step(0.94, wu)).max(max(step(wv, 0.05), step(0.95, wv))),
  );
  const dayWinGlass = mix(color('#15222f'), skyRefl, float(0.22).add(fresnel.mul(0.45)).clamp(0, 0.72));
  const winGlassCol = mix(dayWinGlass, mix(color('#dfd8cc'), color('#5a4332'), isBorgo), wCasement.mul(0.75));
  const winCol = mix(winGlassCol, shutterCol, max(shStateClosed, ajarCovered)).mul(mix(float(1), float(0.54), winReveal));

  // Composizione colore facciata
  const tufoLight = color('#dfd2b6');
  const frameTone = mix(mix(base.mul(1.09), tufoLight, isCentro.mul(0.8)), color('#b8ad99'), isBorgo);
  wallCol = mix(wallCol, base.mul(0.70), plinth);
  wallCol = mix(wallCol, mix(base.mul(1.12), tufoLight, max(isCentro, isFormal).mul(0.70)), cornice.mul(float(1).sub(isBorgo)));
  wallCol = mix(wallCol, wallCol.mul(0.78), corniceShade.mul(float(1).sub(isBorgo)));
  wallCol = mix(wallCol, base.mul(0.66), cornice.mul(isBorgo));
  wallCol = mix(wallCol, tufoLight.mul(0.96), marcapiano);
  wallCol = mix(wallCol, base.mul(0.84), groundBand.mul(0.55));
  wallCol = mix(wallCol, tufoLight.mul(0.95), portalFrame);
  wallCol = mix(wallCol, tufoLight.mul(0.92), resDoorFrame);
  wallCol = mix(wallCol, wallCol.mul(0.80), drip.mul(distFade));
  wallCol = mix(wallCol, frameTone, winFrame.mul(mix(float(0.42), float(0.82), max(isCentro, isBorgo))));
  wallCol = mix(wallCol, vec3(0.87, 0.84, 0.78), sill);
  wallCol = mix(wallCol, shutterCol.mul(0.95), extShutter);
  wallCol = mix(wallCol, winCol, win);
  wallCol = mix(wallCol, woodCol, max(centroDoor, resDoor));
  wallCol = mix(wallCol, color('#2c3035'), shFrameRect);
  wallCol = mix(wallCol, fasciaCol, shFascia);
  wallCol = mix(wallCol, shopOpenCol, shopOpen);
  wallCol = mix(wallCol, roll, shopClosed);
  wallCol = mix(wallCol, color('#18ee68'), anyPharmCross);
  wallCol = mix(wallCol, wallCol.mul(0.58), slabShade);
  wallCol = mix(wallCol, wallCol.mul(0.62), acShade.mul(float(1).sub(win)));
  wallCol = mix(wallCol, mix(color('#d9d8d2'), color('#8f918f'), acGrill), ac.mul(float(1).sub(win)));
  wallCol = mix(wallCol, tufoLight.mul(0.86), corbels);
  wallCol = mix(wallCol, mix(vec3(0.14, 0.14, 0.15), vec3(0.08, 0.08, 0.10), isCentro), railBar);
  wallCol = mix(wallCol, mix(vec3(0.80, 0.78, 0.74), tufoLight.mul(0.92), isCentro), slab);

  // Conci di pietra calcarea irregolari a Erice: corsi da 42 cm, giunti sfalsati, variazione tonale per concio.
  const course = floor(h.div(0.42)), shift = course.mul(0.53), len = float(0.55).add(rnd(vec2(course, id)).mul(0.55));
  const block = floor(u.add(shift).div(len));
  const joint = step(0.93, fract(h.div(0.42))).add(step(0.95, fract(u.add(shift).div(len)))).min(1);
  const stone = isBorgo.mul(float(1).sub(win)).mul(float(1).sub(resDoor)).mul(float(1).sub(shopWindow));
  // Ticket 32 (foto delle vie di Erice): bozze calde a forte variazione, malta più chiara della pietra, ombra sotto ogni concio.
  const stoneN = mx_noise_float(vec3(u.mul(2.3), h.mul(2.3), id));
  wallCol = mix(wallCol, wallCol.mul(float(0.80).add(rnd(vec2(block, course.add(id))).mul(0.34)).add(stoneN.mul(0.10))), stone);
  wallCol = mix(wallCol, mix(color('#c6b597'), wallCol, 0.35), stone.mul(joint));
  wallCol = mix(wallCol, wallCol.mul(0.70), stone.mul(step(fract(h.div(0.42)), 0.07)).mul(float(1).sub(joint)));

  // Tetti: terrazze piane in città e coppi siciliani sulle falde (Erice + edifici taggati roof:shape in OSM).
  const roofNoise = mx_noise_float(positionWorld.xz.mul(0.25)).mul(0.08);
  const flatRoofCol = mix(mix(base.mul(0.78), color('#9d9586'), 0.55), color('#9f8c73'), isCentro.mul(0.45)).mul(float(1).add(roofNoise));

  const slopeDir = normalize(vec2(normalLocal.x, normalLocal.z).add(vec2(1e-4, 0)));
  const slopePerp = vec2(slopeDir.y.negate(), slopeDir.x);
  const uTile = dot(positionWorld.xz, slopePerp);
  const vTile = dot(positionWorld.xz, slopeDir);
  const tileRnd = rnd(vec2(floor(uTile.div(0.24)), floor(vTile.div(0.38))).add(id));
  const ridgeWave = sin(uTile.mul(26.18)).mul(0.5).add(0.5);
  const lapShade = smoothstep(0.0, 0.22, fract(vTile.div(0.38)));
  const clayA = color('#9f5839'), clayB = color('#b97b4f'), clayC = color('#7d462e');
  let tileCol: N = mix(clayA, clayB, tileRnd);
  tileCol = mix(tileCol, clayC, step(0.72, rnd(vec2(floor(uTile.div(0.24)).add(13), floor(vTile.div(0.38))))));
  tileCol = tileCol.mul(float(0.88).add(fract(id.mul(0.17)).mul(0.24)));
  tileCol = tileCol.mul(mix(float(1), float(0.84).add(ridgeWave.mul(0.22)).mul(float(0.82).add(lapShade.mul(0.18))), distFade));
  const roofCol = mix(flatRoofCol, tileCol, pitched);

  // seed < 0: monumento in pietra, niente finestre né negozi
  const isMon = step(seed, -0.5);
  wallCol = mix(wallCol, base, isMon);
  // Occlusione cotta al piede del muro (esclusa dalle vetrine accese di sera)
  const baseAO = mix(float(0.62), float(1), smoothstep(0, 1.6, h)).mul(mix(float(0.88), float(1), smoothstep(0, 12, h)));
  wallCol = wallCol.mul(mix(baseAO, float(1), shopOpen.mul(nightMix).mul(0.6)));

  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  m.colorNode = mix(roofCol, wallCol, wall);

  // Roughness & metalness PBR differenziate: vetri lucidi, persiane satinate, saracinesche/ringhiere metalliche, intonaco opaco.
  const isGlass = wall.mul(float(1).sub(isMon)).mul(max(glassInside, shopOpen)).min(1);
  const isShutter = wall.mul(float(1).sub(isMon)).mul(max(shutterInside, extShutter)).min(1);
  const isMetal = wall.mul(float(1).sub(isMon)).mul(shopClosed.mul(0.55).add(railBar.mul(0.75)).add(shFrameRect.mul(0.45))).min(0.8);
  const wallRough = float(0.90).add(grain.mul(0.06)).clamp(0.80, 0.96);
  const tileRough = mix(float(0.84), float(0.38), wetness.mul(0.75)).sub(ridgeWave.mul(0.08));
  let surfR: N = mix(mix(float(0.92).sub(wetness.mul(0.35)), tileRough, pitched), wallRough, wall);
  surfR = mix(surfR, float(0.56), isShutter);
  surfR = mix(surfR, float(0.40), wall.mul(max(shopClosed, max(railBar, shFascia.mul(0.6)))));
  surfR = mix(surfR, float(0.10), isGlass);
  m.roughnessNode = surfR;
  m.metalnessNode = isMetal;

  // --- EMISSIVO NOTTURNO: interni con profondità nelle vetrine, insegne, croci farmacia e finestre residenziali ---
  const rLit = rnd(vec2(bay.add(id.mul(19)), level.mul(7).add(id.mul(3))));
  const resWinLit = wall.mul(float(1).sub(isMon)).mul(glassInside).mul(float(1).sub(wCasement)).mul(step(0.52, rLit));
  // Stanza interna con tende ai bordi e gradiente caldo (mai rettangoli gialli piatti!)
  const curtain = smoothstep(0.04, 0.24, wu).mul(smoothstep(0.04, 0.24, float(1).sub(wu)));
  const roomParallax = float(0.55).add(smoothstep(0.12, 0.88, wv.sub(vUp.mul(0.25))).mul(0.55));
  const warmLamp = mix(color('#ff9c3e'), color('#ffe2a8'), fract(rLit.mul(13)));
  const coolTv = color('#8ab8ff');
  const lampCol = mix(warmLamp, coolTv, step(0.91, rLit));
  const resEmissive = lampCol.mul(resWinLit).mul(float(0.42).add(curtain.mul(0.58))).mul(roomParallax).mul(nightMix).mul(1.55);

  // Vetrine negozi accese di sera: quasi tutti i bar/ristoranti/farmacie e ~78% degli altri negozi aperti brillano con profondità 3D!
  const shopNightOn = max(isBarOrRest, max(isPharmacy, step(0.24, rLit)));
  const shopEmissive = interiorCol.mul(wall).mul(float(1).sub(isMon)).mul(shopOpen).mul(float(1).sub(shopMetalFrame))
    .mul(shopNightOn).mul(nightMix).mul(1.55);
  // Insegne fascia retroilluminate (solo sui negozi aperti, spente sopra le saracinesche abbassate)
  const bayClosed = canClose.mul(step(0.76, r));
  const fasciaEmissive = fasciaCol.mul(wall).mul(float(1).sub(isMon)).mul(shFascia).mul(float(1).sub(bayClosed)).mul(shopNightOn)
    .mul(float(0.45).add(letterGlyph.mul(0.75))).mul(nightMix).mul(1.05);
  // Croce verde farmacia: accesa leggermente anche di giorno e vividissima al tramonto/sera!
  const crossEmissive = color('#16ff6c').mul(wall).mul(float(1).sub(isMon)).mul(anyPharmCross).mul(mix(float(0.55), float(2.8), nightMix));

  m.emissiveNode = resEmissive.add(shopEmissive).add(fasciaEmissive).add(crossEmissive);
  return m;
}

/** Attributi per-edificio da aggiungere alla geometria estrusa prima di unirla alle altre. */
export function tagBuilding(g: THREE.BufferGeometry, facade: THREE.Color, height: number, seed: number, bmeta = 0, gndAt?: (x: number, z: number) => number) {
  const pos = g.getAttribute('position'), n = pos.count, gnd = new Float32Array(n);
  // costante per triangolo (le due metà di una parete vedono gli stessi due capi): piani orizzontali, contati dal
  // terreno più alto della parete. Interpolato fra i capi, le file di finestre seguivano il pendio.
  if (gndAt && !g.index) for (let t = 0; t + 2 < n; t += 3) {
    let m = 0;
    for (let i = t; i < t + 3; i++) m = Math.max(m, gndAt(pos.getX(i), pos.getZ(i)));
    gnd.fill(m, t, t + 3);
  }
  if (gnd.every((v) => v < 0.3)) gnd.fill(0); // in piano come prima (il cordolo non sposta le finestre)
  g.setAttribute('gnd', new THREE.BufferAttribute(gnd, 1));
  const col = new Float32Array(n * 3), bh = new Float32Array(n).fill(height), sd = new Float32Array(n).fill(seed), bm = new Float32Array(n).fill(bmeta);
  for (let i = 0; i < n; i++) col.set([facade.r, facade.g, facade.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('bh', new THREE.BufferAttribute(bh, 1));
  g.setAttribute('seed', new THREE.BufferAttribute(sd, 1));
  g.setAttribute('bmeta', new THREE.BufferAttribute(bm, 1));
}

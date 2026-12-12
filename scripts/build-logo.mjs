// Ritaglia logo e graffito dai sorgenti master in assets/master/logo/ (mai modificati)
// e genera master HD con trasparenza, asset web WebP (≤ ~150 KB) e icone PWA.
// Uso: node scripts/build-logo.mjs [--preview <percorso-png>]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const MASTER = path.join(ROOT, 'assets/master/logo');
const LOGO_SRC = path.join(MASTER, 'inzaiamo-logo.jpg');
const GRAF_SRC = path.join(MASTER, 'inzaiamo-graffiti.jpg');

const previewIdx = process.argv.indexOf('--preview');
const previewPath = previewIdx >= 0 ? process.argv[previewIdx + 1] : null;

const dataUrl = (p) => `data:image/jpeg;base64,${fs.readFileSync(p).toString('base64')}`;
const saveDataUrl = (out, url) => {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const buf = Buffer.from(url.split(',')[1], 'base64');
  fs.writeFileSync(out, buf);
  return buf.length;
};

const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const res = await page.evaluate(async ({ logoUrl, grafUrl, wantPreview }) => {
    const loadImg = (src) => new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = no;
      im.src = src;
    });
    const toData = (im) => {
      const c = document.createElement('canvas');
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(im, 0, 0);
      return { c, ctx, img: ctx.getImageData(0, 0, c.width, c.height) };
    };

    // Distanza di Chamfer/BFS veloce (raggio in pixel) su maschera binaria (1 = sorgente, 0 = vuoto)
    const distFrom = (mask, W, H, maxD) => {
      const N = W * H;
      const dist = new Uint8Array(N).fill(255);
      const q = new Int32Array(N);
      let head = 0, tail = 0;
      for (let i = 0; i < N; i++) if (mask[i]) { dist[i] = 0; q[tail++] = i; }
      while (head < tail) {
        const p = q[head++], dp = dist[p];
        if (dp >= maxD) continue;
        const x = p % W, y = (p - x) / W;
        const step = (ni) => { if (dist[ni] > dp + 1) { dist[ni] = dp + 1; q[tail++] = ni; } };
        if (x > 0) step(p - 1);
        if (x + 1 < W) step(p + 1);
        if (y > 0) step(p - W);
        if (y + 1 < H) step(p + W);
      }
      return dist;
    };

    // Riempie i buchi interni di una maschera binaria tramite flood-fill dall'esterno (bordi immagine)
    const fillHoles = (mask, W, H) => {
      const N = W * H;
      const ext = new Uint8Array(N);
      const q = new Int32Array(N);
      let head = 0, tail = 0;
      const push = (i) => { if (!mask[i] && !ext[i]) { ext[i] = 1; q[tail++] = i; } };
      for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
      for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
      while (head < tail) {
        const p = q[head++], x = p % W, y = (p - x) / W;
        if (x > 0) push(p - 1);
        if (x + 1 < W) push(p + 1);
        if (y > 0) push(p - W);
        if (y + 1 < H) push(p + W);
      }
      const out = new Uint8Array(N);
      for (let i = 0; i < N; i++) out[i] = ext[i] ? 0 : 1;
      return out;
    };

    // Componente connessa più grande di una maschera binaria
    const largestComponent = (mask, W, H) => {
      const N = W * H;
      const comp = new Int32Array(N).fill(-1);
      const q = new Int32Array(N);
      let bestId = -1, bestSize = 0, cid = 0;
      for (let i = 0; i < N; i++) {
        if (!mask[i] || comp[i] >= 0) continue;
        let head = 0, tail = 0;
        comp[i] = cid; q[tail++] = i;
        while (head < tail) {
          const p = q[head++], x = p % W, y = (p - x) / W;
          const nb = (ni) => { if (mask[ni] && comp[ni] < 0) { comp[ni] = cid; q[tail++] = ni; } };
          if (x > 0) nb(p - 1);
          if (x + 1 < W) nb(p + 1);
          if (y > 0) nb(p - W);
          if (y + 1 < H) nb(p + W);
        }
        if (tail > bestSize) { bestSize = tail; bestId = cid; }
        cid++;
      }
      const out = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (comp[i] === bestId) out[i] = 1;
      return out;
    };

    // Chiusura morfologica (dilate R -> fillHoles -> erode R): chiude piccole interruzioni sul contorno
    // proteggendo i neri interni (pneumatico, ombra 3D) senza ingrossare il bordo esterno.
    const closeAndFill = (fg, W, H, R, keepMainOnly = false) => {
      const N = W * H;
      const d1 = distFrom(fg, W, H, R);
      const dil = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (d1[i] <= R) dil[i] = 1;
      const base = keepMainOnly ? largestComponent(dil, W, H) : dil;
      const filled = fillHoles(base, W, H);
      const inv = new Uint8Array(N);
      for (let i = 0; i < N; i++) inv[i] = filled[i] ? 0 : 1;
      const d2 = distFrom(inv, W, H, R);
      const closed = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (d2[i] > R || (fg[i] && base[i])) closed[i] = 1;
      return closed;
    };

    // --- 1) RITAGLIO LOGO (bianco/arancio su sfondo nero sfumato) ---
    const logoIm = await loadImg(logoUrl);
    const L = toData(logoIm);
    {
      const { width: W, height: H, data: d } = L.img;
      const N = W * H;
      // Pixel sicuramente appartenenti all'artwork (arancio o bianco/grigio sopra lo sfondo carbone ~16..28)
      const fg = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const o = i * 4, r = d[o], g = d[o + 1], b = d[o + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx - mn;
        if (mx >= 44 || sat >= 18) fg[i] = 1;
      }
      // Chiusura raggio 16 px: chiude le brevi interruzioni del bordo arancione senza riempire gli spazi aperti tra le scie
      const solid = closeAndFill(fg, W, H, 16, false);
      const bg = new Uint8Array(N);
      for (let i = 0; i < N; i++) bg[i] = solid[i] ? 0 : 1;
      const distBg = distFrom(bg, W, H, 3);

      const BG_R = 17, BG_G = 18, BG_B = 20;
      for (let i = 0; i < N; i++) {
        const o = i * 4;
        if (bg[i]) {
          d[o + 3] = 0;
        } else if (distBg[i] <= 2) {
          const r = d[o], g = d[o + 1], b = d[o + 2];
          const dist = Math.hypot(r - BG_R, g - BG_G, b - BG_B);
          const a = Math.max(0, Math.min(1, (dist - 10) / 48));
          if (a < 0.99) {
            d[o + 3] = Math.round(a * 255);
            if (a > 0.08) {
              d[o] = Math.max(0, Math.min(255, Math.round((r - (1 - a) * BG_R) / a)));
              d[o + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - a) * BG_G) / a)));
              d[o + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - a) * BG_B) / a)));
            }
          }
        }
      }
      L.ctx.putImageData(L.img, 0, 0);
    }

    // --- 2) RITAGLIO GRAFFITO (solo tag INZAIAMO, senza "ARCADE STREET RACING 90S EDITION" né vicolo) ---
    const grafIm = await loadImg(grafUrl);
    const G = toData(grafIm);
    {
      const { width: W, height: H, data: d } = G.img;
      const N = W * H;

      // Poligono di esclusione per "ARCADE STREET RACING" + "90S EDITION" (rispetta il bordo inferiore della tag e le gocce ai lati)
      const maskC = document.createElement('canvas');
      maskC.width = W; maskC.height = H;
      const mctx = maskC.getContext('2d');
      mctx.fillStyle = '#000';
      mctx.fillRect(0, 0, W, H);
      mctx.fillStyle = '#fff';
      mctx.beginPath();
      mctx.moveTo(516, 610);
      mctx.lineTo(1126, 498);
      mctx.lineTo(1152, 574);
      mctx.lineTo(1065, 760);
      mctx.lineTo(500, 760);
      mctx.closePath();
      mctx.fill();
      const subMask = mctx.getImageData(0, 0, W, H).data;

      // Pixel luminosi o saturi della tag (escludendo la scritta inferiore e i neon/riflessi del vicolo ai lati)
      const fg = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        if (subMask[i * 4] > 127) continue;
        const x = i % W, y = (i - x) / W;
        if (x < 145 || x > 1218 || y < 65 || y > 700) continue;
        if (x < 290 && y < 220) continue; // insegna neon e riflesso azzurro sul muro del vicolo in alto a sinistra
        if (x < 218 && y < 325) continue; // resto neon magenta a sinistra
        if (x > 1190 && y > 330) continue; // riflesso neon magenta sul muro del vicolo a destra
        const o = i * 4, r = d[o], g = d[o + 1], b = d[o + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx - mn;
        if ((sat >= 52 && mx >= 74) || mx >= 132) fg[i] = 1;
      }

      // Chiusura raggio 18 px + sola componente principale: fonde tutte le lettere INZAIAMO, ruota, bandiera,
      // fiamme, frecce e contorni neri in una sagoma unica e scarta luci/riflessi del vicolo.
      const solid = closeAndFill(fg, W, H, 18, true);

      // Riapplica la maschera della sottoscritta e ripulisce l'alone scuro del vicolo lungo il contorno esterno
      const bg = new Uint8Array(N);
      for (let i = 0; i < N; i++) bg[i] = (!solid[i] || subMask[i * 4] > 127) ? 1 : 0;

      // Rifinitura perimetro: rimuove dall'esterno i pixel grigio/verdi smorti del muro del vicolo (fino a 8 px)
      // fermandosi subito sul contorno luminoso/saturo o nero netto della tag.
      const qTrim = new Int32Array(N);
      const trimStep = new Uint8Array(N).fill(255);
      let th = 0, tt = 0;
      for (let i = 0; i < N; i++) if (bg[i]) { trimStep[i] = 0; qTrim[tt++] = i; }
      while (th < tt) {
        const p = qTrim[th++], st = trimStep[p];
        if (st >= 8) continue;
        const x = p % W, y = (p - x) / W;
        const tryPeel = (ni) => {
          if (bg[ni] || trimStep[ni] <= st + 1) return;
          const o = ni * 4, r = d[o], g = d[o + 1], b = d[o + 2];
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx - mn;
          // Scarta residui del muro del vicolo (scuri e poco saturi, o alone verde/oliva scuro attorno alle gocce)
          if (mx < 105 && sat < 62) {
            bg[ni] = 1;
            trimStep[ni] = st + 1;
            qTrim[tt++] = ni;
          }
        };
        if (x > 0) tryPeel(p - 1);
        if (x + 1 < W) tryPeel(p + 1);
        if (y > 0) tryPeel(p - W);
        if (y + 1 < H) tryPeel(p + W);
      }

      // Sfumatura morbida dei 3 px esterni sul bordo del graffito per una resa naturale sul muro
      const distBg = distFrom(bg, W, H, 4);
      const BG_R = 18, BG_G = 21, BG_B = 25;
      for (let i = 0; i < N; i++) {
        const o = i * 4;
        if (bg[i]) {
          d[o + 3] = 0;
        } else if (distBg[i] <= 3) {
          const r = d[o], g = d[o + 1], b = d[o + 2];
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx - mn;
          const dist = Math.hypot(r - BG_R, g - BG_G, b - BG_B);
          const rawA = sat > 48 || mx > 125 ? 1 : Math.max(0, Math.min(1, (dist - 16) / 68));
          const feather = distBg[i] === 1 ? 0.62 : distBg[i] === 2 ? 0.90 : 1;
          const a = Math.min(1, rawA * feather);
          d[o + 3] = Math.round(a * 255);
          if (a > 0.12 && a < 0.99) {
            d[o] = Math.max(0, Math.min(255, Math.round((r - (1 - a) * BG_R) / a)));
            d[o + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - a) * BG_G) / a)));
            d[o + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - a) * BG_B) / a)));
          }
        }
      }
      G.ctx.putImageData(G.img, 0, 0);
    }

    const tightCrop = (srcCanvas, pad = 10) => {
      const { width: W, height: H } = srcCanvas;
      const d = srcCanvas.getContext('2d').getImageData(0, 0, W, H).data;
      let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (d[(y * W + x) * 4 + 3] > 12) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
      x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
      const out = document.createElement('canvas');
      out.width = cw; out.height = ch;
      out.getContext('2d').drawImage(srcCanvas, x0, y0, cw, ch, 0, 0, cw, ch);
      return out;
    };

    const fitCanvas = (src, w, h, padRatio = 0, bgHex = null) => {
      const out = document.createElement('canvas');
      out.width = w; out.height = h;
      const ctx = out.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (bgHex) { ctx.fillStyle = bgHex; ctx.fillRect(0, 0, w, h); }
      const aw = w * (1 - padRatio * 2), ah = h * (1 - padRatio * 2);
      const sc = Math.min(aw / src.width, ah / src.height);
      const dw = src.width * sc, dh = src.height * sc;
      ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return out;
    };

    const logoHd = tightCrop(L.c, 10);
    const grafHd = tightCrop(G.c, 10);

    // Logo web 680 px: nitido anche su schermi 2×/3× (a 108 px d'altezza ≈ 225 px larghi -> 3× = 675 px) e leggero
    const logoWebW = 680;
    const logoWebH = Math.round((logoHd.height / logoHd.width) * logoWebW);
    const logoWeb = fitCanvas(logoHd, logoWebW, logoWebH, 0);

    // Atlante graffito 1024×512 (margine 3% anti-bleeding)
    const grafAtlas = fitCanvas(grafHd, 1024, 512, 0.03);

    // Icone PWA su sfondo #0d0f14 (var(--night))
    const icon192 = fitCanvas(logoHd, 192, 192, 0.07, '#0d0f14');
    const icon512 = fitCanvas(logoHd, 512, 512, 0.07, '#0d0f14');
    const iconMask = fitCanvas(logoHd, 512, 512, 0.16, '#0d0f14');

    let previewUrl = null;
    if (wantPreview) {
      const pv = document.createElement('canvas');
      pv.width = 1400; pv.height = 960;
      const pctx = pv.getContext('2d');
      pctx.fillStyle = '#0d0f14'; pctx.fillRect(0, 0, 700, 360);
      pctx.fillStyle = '#e8e4da'; pctx.fillRect(700, 0, 700, 360);
      pctx.fillStyle = '#d8c7aa'; pctx.fillRect(0, 360, 700, 360);
      pctx.fillStyle = '#7e7970'; pctx.fillRect(700, 360, 700, 360);
      pctx.fillStyle = '#242830'; pctx.fillRect(0, 720, 1400, 240);
      const drawIn = (im, x, y, w, h) => {
        const s = Math.min((w - 40) / im.width, (h - 40) / im.height);
        pctx.drawImage(im, x + (w - im.width * s) / 2, y + (h - im.height * s) / 2, im.width * s, im.height * s);
      };
      drawIn(logoWeb, 0, 0, 700, 360);
      drawIn(logoWeb, 700, 0, 700, 360);
      drawIn(grafAtlas, 0, 360, 700, 360);
      drawIn(grafAtlas, 700, 360, 700, 360);
      pctx.drawImage(icon192, 60, 744, 192, 192);
      pctx.drawImage(icon512, 300, 744, 192, 192);
      pctx.drawImage(iconMask, 540, 744, 192, 192);
      pctx.strokeStyle = '#ff6a00'; pctx.lineWidth = 2;
      pctx.beginPath(); pctx.arc(540 + 96, 744 + 96, 192 * 0.4, 0, Math.PI * 2); pctx.stroke();
      previewUrl = pv.toDataURL('image/png');
    }

    return {
      dims: {
        logoHd: [logoHd.width, logoHd.height],
        grafHd: [grafHd.width, grafHd.height],
        logoWeb: [logoWeb.width, logoWeb.height],
        grafAtlas: [grafAtlas.width, grafAtlas.height],
      },
      logoHd: logoHd.toDataURL('image/png'),
      grafHd: grafHd.toDataURL('image/png'),
      logoWeb: logoWeb.toDataURL('image/webp', 0.84),
      grafAtlas: grafAtlas.toDataURL('image/webp', 0.82),
      icon192: icon192.toDataURL('image/png'),
      icon512: icon512.toDataURL('image/png'),
      iconMask: iconMask.toDataURL('image/png'),
      previewUrl,
    };
  }, { logoUrl: dataUrl(LOGO_SRC), grafUrl: dataUrl(GRAF_SRC), wantPreview: Boolean(previewPath) });

  const sizes = {
    'assets/master/logo/inzaiamo-logo-hd.png': saveDataUrl(path.join(MASTER, 'inzaiamo-logo-hd.png'), res.logoHd),
    'assets/master/logo/inzaiamo-graffiti-hd.png': saveDataUrl(path.join(MASTER, 'inzaiamo-graffiti-hd.png'), res.grafHd),
    'public/icons/logo.webp': saveDataUrl(path.join(ROOT, 'public/icons/logo.webp'), res.logoWeb),
    'public/tex/graffiti-atlas.webp': saveDataUrl(path.join(ROOT, 'public/tex/graffiti-atlas.webp'), res.grafAtlas),
    'public/icons/icon-192.png': saveDataUrl(path.join(ROOT, 'public/icons/icon-192.png'), res.icon192),
    'public/icons/icon-512.png': saveDataUrl(path.join(ROOT, 'public/icons/icon-512.png'), res.icon512),
    'public/icons/icon-maskable-512.png': saveDataUrl(path.join(ROOT, 'public/icons/icon-maskable-512.png'), res.iconMask),
  };
  if (previewPath && res.previewUrl) saveDataUrl(previewPath, res.previewUrl);

  console.log('Dimensioni:', res.dims);
  for (const [k, b] of Object.entries(sizes)) console.log(`  ${k}: ${(b / 1024).toFixed(1)} KB`);
  const webRuntime = sizes['public/icons/logo.webp'] + sizes['public/tex/graffiti-atlas.webp'];
  console.log(`Totale web runtime (logo + graffiti): ${(webRuntime / 1024).toFixed(1)} KB`);
} finally {
  await browser.close();
}

// Precalcolo della salita (public/data/salita.bin, da `npm run salita`): le linee 3D della rete (roadnet.ts) e quanto
// il terreno scende sotto strade e scarpate (terrain.fit). Sono le due fasi più care dell'avvio con i dati più piccoli.
// Linee al millimetro, terreno al centimetro, a interi variabili: il gioco li legge, e anche il calcolo da capo passa da qui (stesso arrotondamento),
// così precalcolato e ricalcolato sono identici al byte. tests/smoke.spec.ts controlla che il file sia aggiornato.
type P3 = [number, number, number];
export type Salita = { lines: P3[][]; hill: boolean[]; drops: [number, number][] }; // drops: [nodo, cm]

const VERSION = 2;

export function encodeSalita(s: Salita): Uint8Array {
  const out: number[] = [];
  const u = (v: number) => { do { let b = v % 128; v = Math.floor(v / 128); if (v) b |= 128; out.push(b); } while (v); };
  const z = (v: number) => u(v < 0 ? -2 * v - 1 : 2 * v); // segno a zigzag
  u(VERSION); u(s.lines.length);
  s.lines.forEach((l, i) => {
    u(l.length); u(s.hill[i] ? 1 : 0);
    let px = 0, pz = 0, py = 0;
    for (const [x, zz, y] of l) {
      const cx = Math.round(x * 1000), cz = Math.round(zz * 1000), cy = Math.round(y * 1000);
      z(cx - px); z(cz - pz); z(cy - py); px = cx; pz = cz; py = cy;
    }
  });
  u(s.drops.length);
  let prev = 0;
  for (const [i, d] of s.drops) { u(i - prev); u(d); prev = i; }
  return Uint8Array.from(out);
}

export function decodeSalita(buf: Uint8Array): Salita {
  let p = 0;
  const u = () => { let v = 0, m = 1, b; do { b = buf[p++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  const z = () => { const v = u(); return v % 2 ? -(v + 1) / 2 : v / 2; };
  if (u() !== VERSION) throw new Error('salita.bin: versione diversa, rigenerare con npm run salita');
  const lines: P3[][] = [], hill: boolean[] = [];
  for (let n = u(), i = 0; i < n; i++) {
    const len = u(), l: P3[] = [];
    hill.push(u() === 1);
    let x = 0, zz = 0, y = 0;
    for (let k = 0; k < len; k++) { x += z(); zz += z(); y += z(); l.push([x / 1000, zz / 1000, y / 1000]); }
    lines.push(l);
  }
  const drops: [number, number][] = [];
  for (let n = u(), i = 0, prev = 0; i < n; i++) { prev += u(); drops.push([prev, u()]); }
  return { lines, hill, drops };
}

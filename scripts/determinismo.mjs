// Determinismo della fisica tra browser (ticket wayfinder 11).
// Stessa guida scriptata (input fissi, passo fisso 60 Hz, città vera con collisioni) in ogni browser installato:
// la posa dell'auto viene registrata al bit ogni secondo e confrontata. Serve `npm run dev` acceso (porta 5173).
// Uso: node scripts/determinismo.mjs [chromium firefox webkit]
import { chromium, firefox, webkit } from '@playwright/test';
import os from 'node:os';
import { readFileSync } from 'node:fs';

const URL = process.env.URL ?? 'http://localhost:5173';
const CHROME = `${os.homedir()}/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome`; // vedi playwright.config.ts
const ENGINES = { chromium: [chromium, { executablePath: CHROME }], firefox: [firefox, {}], webkit: [webkit, {}] };

const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ENGINES);
const results = {};
for (const name of want) {
  const [type, opts] = ENGINES[name];
  let b;
  try { b = await type.launch(opts); } catch (e) { console.log(`${name}: non installato (${e.message.split('\n')[0]})`); continue; }
  const p = await b.newPage();
  await p.goto(`${URL}/fonts/OFL-Saira.txt`); // un documento di testo della stessa origine: il gioco non parte
  results[name] = await p.evaluate(async () => (await import('/tests/determinismo.page.ts')).drive());
  console.log(`${name.padEnd(8)} fine a [${results[name].end}]  impronta ${results[name].marks.at(-1)}`);
  await b.close();
}
const names = Object.keys(results);
// prova.html confronta il telefono con questa impronta: se la fisica o la città cambiano va aggiornata.
const REF = readFileSync(`${import.meta.dirname}/../prova.html`, 'utf8').match(/const REF = '([0-9a-f]+)'/)[1];
const first = results[names[0]]?.marks.at(-1);
if (first && first !== REF) console.log(`ATTENZIONE: aggiorna REF in prova.html (${REF} → ${first})`);
if (names.length < 2) { console.log('Servono almeno due browser per il confronto.'); process.exit(names.length ? 0 : 1); }
let same = true;
for (const n of names.slice(1)) {
  const k = results[n].marks.findIndex((h, i) => h !== results[names[0]].marks[i]);
  if (k < 0) console.log(`${n} = ${names[0]}: identici al bit per 20 s`);
  else { same = false; console.log(`${n} ≠ ${names[0]}: divergono entro il secondo ${k + 1}`); }
}
process.exit(same ? 0 : 1);

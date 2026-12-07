// Misure di guida (ticket 31): sterzo, colpetto di tastiera, spinta, frenata, derapata. Serve `npm run dev` acceso.
// Uso: node scripts/guida.mjs ['{"assist":{"yaw":0.3}}']   (JSON facoltativo: ritocchi di TUNE/ASSIST da provare)
//      node scripts/guida.mjs '{"slope":0.1}'           (rampa: 10% in salita; -0.1 in discesa, ticket 30)
import { chromium } from '@playwright/test';
import os from 'node:os';

const URL = process.env.URL ?? 'http://localhost:5173';
const CHROME = `${os.homedir()}/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome`; // vedi playwright.config.ts
const over = JSON.parse(process.argv[2] ?? '{}');
const b = await chromium.launch({ executablePath: CHROME });
const p = await b.newPage();
p.on('pageerror', (e) => console.error(e.message));
await p.goto(`${URL}/fonts/OFL-Saira.txt`); // stessa origine, il gioco non parte
const r = await p.evaluate(async (o) => (await import('/tests/guida.page.ts')).measure(o), over);
await b.close();
for (const [k, v] of Object.entries(r)) { console.log(`-- ${k}`); console.table(v); }

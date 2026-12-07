import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome' });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5173/tmp-vista/prof.html'); await p.waitForFunction(() => window.__done, null, { timeout: 400000 });
console.log((await p.evaluate(() => window.__log)).join('\n')); await b.close();

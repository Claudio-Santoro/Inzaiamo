import { test, expect, type Page } from '@playwright/test';

type V3 = [number, number, number];
const g = (page: Page, fn: string) => page.evaluate(`window.__game.${fn}()`) as Promise<V3>;
// Aspetta secondi SIMULATI (fisica a passo fisso), non reali: il test regge anche con il rendering software a pochi fps.
const sim = async (page: Page, secs: number) => {
  const t0 = (await page.evaluate('window.__game.simTime()')) as number;
  await page.waitForFunction((t) => (window as any).__game.simTime() >= t, t0 + secs, { timeout: 90_000 });
};

test('carica, disegna, l\'auto accelera e sterza a destra', async ({ page }) => {
  test.setTimeout(240_000); // rendering software in WSL: a volte quasi 3 minuti solo per caricare e guidare
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // preset basso: qui si verifica la fisica, e col rendering software in WSL il preset automatico disegna < 1 fps
  await page.addInitScript(() => localStorage.setItem('inzaiamo.quality', 'low'));
  await page.goto('/');
  await page.waitForFunction('window.__game?.ready', null, { timeout: 90_000 });
  await page.click('#events [data-ev="-1"]'); // menu: guida libera
  await sim(page, 1); // l'auto si posa sulle sospensioni

  expect(await page.evaluate('window.__game.triangles()')).toBeGreaterThan(1000);

  const p0 = await g(page, 'pos'), f0 = await g(page, 'fwd');
  await page.keyboard.down('KeyW');
  await sim(page, 2.5);
  const p1 = await g(page, 'pos');
  const ahead = (p1[0] - p0[0]) * f0[0] + (p1[2] - p0[2]) * f0[2];
  expect(ahead, 'col gas l\'auto va avanti').toBeGreaterThan(5);

  await page.keyboard.down('KeyD');
  await sim(page, 1.2);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyW');
  const f2 = await g(page, 'fwd');
  // destra di "avanti" (asse Y in su) = avanti × su → (-fz, fx) nel piano; con D la nuova direzione deve girare da quella parte.
  const turn = f2[0] * -f0[2] + f2[2] * f0[0];
  expect(turn, 'con D l\'auto gira a destra').toBeGreaterThan(0.05);
  expect(errors).toEqual([]);
});

test('i palazzi fermano l\'auto', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/prova.html'); // pagina leggera: serve solo il server di Vite
  const r = (await page.evaluate("import('/tests/muro.page.ts').then((m) => m.crash())")) as { dist: number; speed: number };
  expect(r.dist).toBeLessThan(40);
  expect(r.speed).toBeLessThan(2);
});

test('nel replay dello schianto anche le altre auto tornano a quel momento', async ({ page }) => {
  await page.goto('/fonts/OFL-Saira.txt'); // stessa origine senza il client di Vite (che ricarica dopo una modifica)
  const r = (await page.evaluate("import('/tests/replay.page.ts').then((m) => m.replayOthers())")) as { live: number; replayCar: number; replayOther: number; after: number };
  expect(r.live).toBe(160);
  // il giocatore torna indietro di ~0,55 s (33 passi da 0,5 m) e l'altra auto con lui (33 passi da 1 m)
  expect(r.replayCar, JSON.stringify(r)).toBeLessThan(30 - 15);
  expect(r.replayOther - 100, JSON.stringify(r)).toBeCloseTo((r.replayCar) * 2, 0);
  expect(r.after).toBe(162);
});

test('a 60 km/h un lampione cade e la salute non scende', async ({ page }) => {
  test.setTimeout(120_000); // costruisce la città intera: in WSL ~56 s dal ticket 43
  await page.goto('/fonts/OFL-Saira.txt'); // stessa origine senza avviare il gioco né prova.html
  const r = (await page.evaluate("import('/tests/palo.page.ts').then((m) => m.knockLamp())")) as {
    hitTick: number; hitKmh: number; afterKmh: number; brokenBeforeReset: number; brokenAfterReset: number; healthBefore: number; health: number;
  };
  expect(r.hitTick, JSON.stringify(r)).toBeGreaterThan(0);
  expect(r.hitKmh, 'velocità all\'urto ≥ 60 km/h').toBeGreaterThanOrEqual(60);
  expect(r.afterKmh, 'l\'urto rallenta un po\' ma non ferma').toBeLessThan(r.hitKmh);
  expect(r.afterKmh).toBeGreaterThan(45);
  expect(r.brokenBeforeReset, 'il palo cade').toBeGreaterThanOrEqual(1);
  expect(r.health, 'l\'urto del palo non toglie salute').toBe(r.healthBefore);
  expect(r.health, 'la salute resta piena (10/10 tacche)').toBeGreaterThan(95);
  expect(r.brokenAfterReset, 'resetProps rialza i pali').toBe(0);
});

test('un\'auto in sosta colpita si sposta e torna al suo posto', async ({ page }) => {
  test.setTimeout(120_000); // costruisce la città intera come il test del lampione
  await page.goto('/fonts/OFL-Saira.txt');
  const r = (await page.evaluate("import('/tests/sosta.page.ts').then((m) => m.pushParked())")) as {
    hit: number; hitKmh: number; maxDv: number; health: number; moved: number; movedAfterReset: number; backInPlace: number;
  };
  expect(r.hit, JSON.stringify(r)).toBeGreaterThan(0);
  expect(r.hitKmh).toBeGreaterThan(45);
  // contro un muro il salto di velocità è quasi tutta la velocità; contro 1000 kg che si spostano circa la metà
  expect(r.maxDv, 'frena meno di un muro').toBeLessThan((r.hitKmh / 3.6) * 0.7);
  expect(r.health, 'costa meno di un muro').toBeGreaterThan(100 - 0.8 * (r.hitKmh / 3.6 - 2.8) * 0.8);
  expect(r.moved, 'l\'auto colpita si sposta').toBeGreaterThan(1);
  expect(r.movedAfterReset, 'resetProps la rimette al suo posto').toBe(0);
  expect(r.backInPlace).toBeGreaterThanOrEqual(1);
});

test('fuori strada in salita l\'auto resta sul terreno', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/prova.html');
  const worst = (await page.evaluate("import('/tests/salita.page.ts').then((m) => m.offRoad())")) as number;
  expect(worst, 'scarto minimo auto - superficie').toBeGreaterThan(0.2);
});

// Verifica di tutta la rete stradale (strade sospese, terreno sopra le strade, gradini, cordoli, arredo, strade
// interrotte): l'obiettivo è zero; intanto il conto non deve crescere (si abbassa RETE_MAX quando scende).
const RETE_MAX = 1700;
test('la rete stradale è senza difetti', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/prova.html');
  const r = (await page.evaluate("import('/tests/rete.page.ts').then((m) => m.net())")) as { stale: boolean; total: number; counts: Record<string, number>; worst: unknown[] };
  console.log('difetti della rete:', r.total, JSON.stringify(r.counts));
  expect(r.total, JSON.stringify(r.worst)).toBeLessThanOrEqual(RETE_MAX);
  expect(r.stale, 'public/data/salita.bin non è aggiornato: npm run salita').toBe(false);
});

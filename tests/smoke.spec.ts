import { test, expect, type Page } from '@playwright/test';

type V3 = [number, number, number];
const g = (page: Page, fn: string) => page.evaluate(`window.__game.${fn}()`) as Promise<V3>;

test('carica, disegna, l\'auto accelera e sterza a destra', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction('window.__game?.ready', null, { timeout: 45_000 });
  await page.waitForTimeout(1500); // l'auto si posa sulle sospensioni

  expect(await page.evaluate('window.__game.triangles()')).toBeGreaterThan(1000);

  const p0 = await g(page, 'pos'), f0 = await g(page, 'fwd');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2500);
  const p1 = await g(page, 'pos');
  const ahead = (p1[0] - p0[0]) * f0[0] + (p1[2] - p0[2]) * f0[2];
  expect(ahead, 'col gas l\'auto va avanti').toBeGreaterThan(5);

  await page.keyboard.down('KeyD');
  await page.waitForTimeout(1200);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyW');
  const f2 = await g(page, 'fwd');
  // destra di "avanti" (asse Y in su) = avanti × su → (-fz, fx) nel piano; con D la nuova direzione deve girare da quella parte.
  const turn = f2[0] * -f0[2] + f2[2] * f0[0];
  expect(turn, 'con D l\'auto gira a destra').toBeGreaterThan(0.05);
  expect(errors).toEqual([]);
});

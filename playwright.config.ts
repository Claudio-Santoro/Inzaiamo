import { defineConfig } from '@playwright/test';

// ponytail: usa il Chromium già in cache (rev. 1228). Per quello "giusto": npx playwright install chromium, poi togli executablePath.
const CHROME = process.env.CHROME ?? `${process.env.HOME}/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome`;

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  webServer: { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: true },
  use: {
    baseURL: 'http://localhost:5199',
    viewport: { width: 1280, height: 720 },
    launchOptions: { executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
});

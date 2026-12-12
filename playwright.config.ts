import { defineConfig } from '@playwright/test';

// Il Chromium di Playwright (npx playwright install chromium firefox webkit); CHROME=<percorso> per usarne un altro.
const CHROME = process.env.CHROME;

export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  webServer: { command: 'npx vite --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true }, // riusa npm run dev se è acceso
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 640, height: 360 }, // piccolo: il rendering software in WSL è lento e qui si verifica la fisica
    // niente --use-angle=swiftshader: in WSL blocca requestAnimationFrame (1 frame ogni 2 s)
    launchOptions: { executablePath: CHROME, args: ['--enable-unsafe-swiftshader'] },
  },
});

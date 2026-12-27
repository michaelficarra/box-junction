import { defineConfig, devices } from '@playwright/test';
import { SITE } from './tests/browser/site.ts';

// Headless Chromium draws in software unless it is told otherwise, which makes every test several times slower. CI has no
// graphics card to use instead.
const args = process.platform === 'darwin' && !process.env.CI ? ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] : [];

// Firefox tries out the graphics driver each time it starts, and gives up on 3D if that takes over 4 seconds. The first start
// on a new machine can take longer than that, with nothing wrong with the driver.
const firefoxUserPrefs = { 'webgl.force-enabled': true };

// Runs against the production build in `dist`, so run `npm run build` first.
export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: process.env.CI ? 2 : 4,
  // Drawing in software can take several seconds to start, and up to a second for each picture on a machine that is busy.
  timeout: process.env.CI ? 240_000 : 30_000,
  expect: { timeout: process.env.CI ? 20_000 : 5_000 },
  use: { baseURL: SITE, trace: 'retain-on-failure', launchOptions: { args } },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 860 }, launchOptions: { firefoxUserPrefs } } },
    { name: 'iphone', use: { ...devices['iPhone 15'], launchOptions: {} } },
  ],
  webServer: { command: 'node tests/browser/serve.ts', url: SITE, reuseExistingServer: false },
});

import { defineConfig, devices } from '@playwright/test';

/**
 * Tests e2e du web contre une VRAIE API locale (base de test jetable).
 * Voir README, section « Tests ».
 *
 * - E2E_API_URL : API locale (défaut http://localhost:3000)
 * - E2E_BASE_URL : web (défaut http://localhost:4200, lancé par `ng serve` si absent)
 * - PW_CHROMIUM_PATH : chemin d'un Chromium déjà installé (optionnel)
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
    trace: 'off',
    screenshot: 'only-on-failure',
    launchOptions: process.env['PW_CHROMIUM_PATH']
      ? { executablePath: process.env['PW_CHROMIUM_PATH'] }
      : {},
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : {
        command: 'npx ng serve --port 4200',
        url: 'http://localhost:4200',
        reuseExistingServer: true,
        timeout: 180_000,
      },
});

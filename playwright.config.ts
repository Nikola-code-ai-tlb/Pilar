import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  timeout: 45000,
  expect: { timeout: 18000 },
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5191',
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'pnpm dev --port 5191 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:5191',
    reuseExistingServer: false,
    env: {
      VITE_NEON_AUTH_URL: '',
      VITE_GOOGLE_AUTH: 'false',
      VITE_BILLING: 'false',
      VITE_PILAR_ORIGIN: '',
      VITE_CONTACT_EMAIL: '',
      VITE_SUPPORT_CHECKOUT: '',
      VITE_SUPPORT_PORTAL: '',
      VITE_SUPPORT_MONTHLY_PRICE: '',
      VITE_SPONSOR_NAME: '',
      VITE_SPONSOR_MESSAGE: '',
      VITE_SPONSOR_URL: '',
      VITE_SPONSOR_ARTICLES: '',
    },
    timeout: 120000,
  },
  reporter: 'list',
})

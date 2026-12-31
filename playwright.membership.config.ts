import { defineConfig } from '@playwright/test'
import pilot from './playwright.pilot.config'

const baseURL = 'http://127.0.0.1:5195'
export default defineConfig({
  ...pilot,
  outputDir: 'tmp/membership-results',
  grepInvert: undefined,
  grep: /@membership/,
  use: { ...pilot.use, baseURL, timezoneId: 'UTC' },
  webServer: {
    command: 'pnpm dev --port 5195 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      VITE_NEON_AUTH_URL: 'https://auth.example.test/neondb/auth',
      VITE_GOOGLE_AUTH: 'true',
      VITE_BILLING: 'true',
      VITE_PILAR_ORIGIN: 'https://pilar.example.test',
      VITE_CONTACT_EMAIL: 'feedback@example.test',
      VITE_SUPPORT_CHECKOUT: '',
      VITE_SUPPORT_PORTAL: '',
      VITE_SUPPORT_MONTHLY_PRICE: '',
      VITE_SPONSOR_NAME: '',
      VITE_SPONSOR_MESSAGE: '',
      VITE_SPONSOR_URL: '',
      VITE_SPONSOR_ARTICLES: '',
    },
  },
})

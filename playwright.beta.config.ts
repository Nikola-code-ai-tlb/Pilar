import { defineConfig } from '@playwright/test'
import pilot from './playwright.pilot.config'

const baseURL = 'http://127.0.0.1:5194'
export default defineConfig({
  ...pilot,
  outputDir: 'tmp/beta-results',
  grepInvert: undefined,
  grep: /@beta/,
  use: { ...pilot.use, baseURL },
  webServer: {
    command: 'pnpm dev --port 5194 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      VITE_NEON_AUTH_URL: 'https://auth.example.test/neondb/auth',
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
  },
})

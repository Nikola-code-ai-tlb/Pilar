import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5192'
export default defineConfig({
  testDir: 'pilot-tests',
  grepInvert: /@beta|@membership/,
  outputDir: 'tmp/pilot-results',
  workers: 1,
  timeout: 45000,
  expect: { timeout: 15000 },
  reporter: 'list',
  use: {
    baseURL,
    serviceWorkers: 'block',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm dev --port 5192 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      VITE_NEON_AUTH_URL: 'https://auth.example.test/neondb/auth',
      VITE_GOOGLE_AUTH: 'true',
      VITE_BILLING: 'false',
      VITE_PILAR_ORIGIN: 'https://pilar.example.test',
      VITE_CONTACT_EMAIL: 'feedback@example.test',
      VITE_SUPPORT_CHECKOUT: 'https://buy.stripe.com/test_pilar',
      VITE_SUPPORT_PORTAL: 'https://billing.stripe.com/p/login/test_pilar',
      VITE_SUPPORT_MONTHLY_PRICE: 'USD 3',
      VITE_SPONSOR_NAME: 'Sample Press',
      VITE_SPONSOR_MESSAGE: 'Bilingual stories for language learners.',
      VITE_SPONSOR_URL: 'https://sponsor.example.test/books',
      VITE_SPONSOR_ARTICLES: JSON.stringify({
        ru: {
          title: 'По дороге в библиотеку',
          level: 'A2',
          paragraphs: ['Вчера Лена взяла две книги.', 'Сегодня она читает их в парке.'],
          translations: {
            en: ['Yesterday Lena borrowed two books.', 'Today she is reading them in the park.'],
            es: ['Ayer Lena tomó prestados dos libros.', 'Hoy los lee en el parque.'],
          },
        },
      }),
    },
  },
})

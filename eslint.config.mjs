import js from '@eslint/js'
import ts from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'

export default ts.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/vendor/**',
      '**/.*/**',
      '**/dist/**',
      'tmp/**',
      'test-results/**',
      'playwright-report/**',
      'src/routeTree.gen.ts',
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mts}'],
    plugins: { 'react-hooks': hooks },
    rules: { 'react-hooks/rules-of-hooks': 'error' },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      globals: Object.fromEntries(
        [
          'process',
          'Buffer',
          'TextDecoder',
          'TextEncoder',
          'URL',
          'Response',
          'Headers',
          'Request',
          'ReadableStream',
          'AbortController',
          'AbortSignal',
          'fetch',
          'Blob',
          'FormData',
          'console',
          'crypto',
          'setTimeout',
          'clearTimeout',
          'document',
          'window',
          'performance',
          'structuredClone',
          'atob',
          'btoa',
        ].map((k) => [k, 'readonly']),
      ),
    },
  },
)

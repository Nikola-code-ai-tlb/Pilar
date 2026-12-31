import { defineConfig, loadEnv, type PreviewServer, type ViteDevServer } from 'vite'
import { pathToFileURL } from 'node:url'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { launchSettings } from './src/launch.ts'
function localLessons(server: ViteDevServer | PreviewServer) {
  const entry = pathToFileURL('local/server.mjs').href
  server.middlewares.use('/__pilar', async (request, response) => {
    try {
      const { handleLocal } = await import(entry)
      await handleLocal(request, response)
    } catch (error) {
      console.error('Local lesson server failed to start', error)
      response.writeHead(503).end()
    }
  })
}
export default defineConfig({
  plugins: [
    {
      name: 'pilar-launch-settings',
      config(_, { command, mode }) {
        // Opt in explicitly. Ordinary development and tests stay on the local Worker.
        if (command !== 'serve' || mode !== 'connected') return
        const env = loadEnv(mode, process.cwd(), ['PILAR_DEV_API_ORIGIN', 'VITE_NEON_AUTH_URL'])
        const target = env.PILAR_DEV_API_ORIGIN
        if (
          !URL.canParse(target) ||
          new URL(target).origin !== target ||
          !target.startsWith('https://') ||
          !env.VITE_NEON_AUTH_URL
        )
          throw new Error(
            'Set PILAR_DEV_API_ORIGIN (HTTPS origin) and VITE_NEON_AUTH_URL in .env.connected.local.',
          )
        console.info('Connected mode uses real accounts and saves changes to ' + target)
        return {
          server: {
            proxy: {
              '/api': {
                target,
                changeOrigin: true,
                configure(proxy) {
                  // Pilar's Worker uses bearer tokens. Keep unrelated localhost cookies local.
                  proxy.on('proxyReq', (request) => request.removeHeader('cookie'))
                  proxy.on('proxyRes', (response) => {
                    delete response.headers['set-cookie']
                  })
                },
              },
            },
          },
        }
      },
      configResolved(config) {
        // Reject partial funding configurations before a deployment can replace the reader.
        launchSettings(config.env)
      },
    },
    { name: 'pilar-local', configureServer: localLessons, configurePreviewServer: localLessons },
    tanstackStart({
      prerender: { enabled: true, autoSubfolderIndex: false, crawlLinks: false },
      pages: [{ path: '/' }, { path: '/privacy' }],
    }),
    react(),
    tailwindcss(),
  ],
  // Keep the local prerender listener and Node fetch on the same loopback address.
  preview: { host: '127.0.0.1' },
  server: {
    watch: { ignored: ['**/tmp/**', '**/test-results/**', '**/playwright-report/**'] },
    proxy: { '/api': 'http://127.0.0.1:8787' },
    fs: {
      // Preserve Vite's default deny list and protect Wrangler's local settings.
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '.dev.vars',
        '.dev.vars.*',
        '.neon',
        '**/.wrangler/**',
      ],
    },
  },
})

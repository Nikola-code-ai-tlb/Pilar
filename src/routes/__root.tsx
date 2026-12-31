import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/newsreader/standard.css'
import '@fontsource-variable/newsreader/standard-italic.css'
import '@fontsource-variable/source-serif-4/standard.css'
import '@fontsource-variable/source-serif-4/standard-italic.css'
import '../styles/app.css'
import { launch } from '../launch'

const description =
  'Read a short article, listen at your pace and tap any word for its meaning. Try a free language lesson with Pilar.'
export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: 'Pilar · Daily language lessons' },
      { name: 'description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: 'Pilar · A language lesson a day' },
      { property: 'og:description', content: description },
      ...(launch.origin ? [{ property: 'og:image', content: launch.origin + '/pilar-coast.webp' }] : []),
    ],
    links: [{ rel: 'icon', href: '/pilar.svg' }],
  }),
  component: Outlet,
  shellComponent: ({ children }) => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `if (/[?&](reader|sample|auth|billing)=/.test(location.search)) document.documentElement.dataset.openingReader = 'true'`,
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  ),
})

import { ClientOnly, createFileRoute } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Landmark } from 'lucide-react'
import { useSession } from '../auth'
import { SiteProvider } from '../site'
import { sampleLanguages } from '../languages'
import { AccountForm } from '../components/AccountForm'
import { Landing } from '../components/Landing'

export const Route = createFileRoute('/')({
  component: () => (
    <ClientOnly
      fallback={
        <div inert className="landing-preview">
          <Landing />
        </div>
      }
    >
      <SiteProvider>
        <App />
      </SiteProvider>
    </ClientOnly>
  ),
})

const Workspace = lazy(() => import('../App'))

function App() {
  const { data: session, isPending, error } = useSession()
  const [reader] = useState(() => {
    const query = new URLSearchParams(location.search)
    return (
      query.get('reader') === '1' ||
      sampleLanguages.includes(query.get('sample') || '') ||
      query.has('auth') ||
      query.has('billing')
    )
  })
  // Better Auth also marks guest session refreshes pending. Keep the open
  // workspace mounted during those checks, including email verification.
  const [opening, setOpening] = useState(true)
  useEffect(() => {
    if (
      !isPending &&
      session?.user.emailVerified === false &&
      new URLSearchParams(location.search).has('auth')
    )
      history.replaceState(history.state, '', '/?reader=1')
  }, [isPending, session])
  if (opening) {
    if (isPending) return reader ? <div className="loading">Opening Pilar…</div> : <Landing />
    setOpening(false)
  }
  // Older accounts can arrive with a session created before verification was
  // required. Keep the library, polling and audio requests unmounted until then.
  if (session?.user.emailVerified === false)
    return (
      <main className="welcome">
        <section className="w-full max-w-md px-6 py-10">
          <Landmark className="mx-auto" />
          <h1 className="page-heading text-center">Verify your email</h1>
          <AccountForm key={session.user.id + session.user.email} verificationEmail={session.user.email} />
        </section>
      </main>
    )
  if (!reader && !session) return <Landing sessionError={!!error} />
  return (
    <Suspense fallback={<div className="loading">Opening Pilar…</div>}>
      <Workspace key={session?.user.id || 'guest'} session={session} sessionError={!!error} />
    </Suspense>
  )
}

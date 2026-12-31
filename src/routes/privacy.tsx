import { createFileRoute } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { launch } from '../launch'
import { readSetting } from '../storage'
import '../styles/privacy.css'

const title = 'Privacy at Pilar'
const summary = 'How Pilar stores your lessons, prepares new readings and lets you manage your data.'

export const Route = createFileRoute('/privacy')({
  head: () => ({
    meta: [
      { title },
      { name: 'description', content: summary },
      { property: 'og:title', content: title },
      { property: 'og:description', content: summary },
    ],
  }),
  component: Privacy,
})

function Privacy() {
  useEffect(() => {
    if (readSetting('pilar.theme') === 'dark') document.documentElement.dataset.theme = 'dark'
  }, [])

  return (
    <main className="privacy-notice">
      <header>
        <a className="brand" href="/">
          <img alt="" src="/pilar.svg" />
          Pilar
        </a>
        <span className="overline accent">Privacy notice</span>
      </header>
      <h1>{title}</h1>
      <p className="privacy-intro">
        You can try a sample without an account. Sign up if you want personalized lessons and a library that
        follows you across devices.
      </p>
      <section>
        <h2>On this device</h2>
        <p>
          Pilar uses your browser’s local storage for sample progress, saved words, writing and preferences
          like dark mode, site language and translation choices. Sample work stays separate when you sign in.
          Anyone using the same browser profile can open it. Clear Pilar’s site data in your browser to remove
          it.
        </p>
        <p>Invitations share a public sample in your chosen language. Your library stays private.</p>
        {launch.billing && (
          <p>
            If you choose Plus before signing in, this tab remembers to open the membership panel for up to 15
            minutes. Signing in alone never starts a subscription.
          </p>
        )}
      </section>
      <section>
        <h2>When you sign up</h2>
        <p>
          Neon Auth handles your email address, password, verification and password reset codes. It uses
          cookies to keep you signed in. Sign out on shared devices.
        </p>
        {launch.google && (
          <p>
            If you choose Google sign-in, Google shares your email address and basic profile with Neon Auth to
            identify your Pilar account. Your Google password stays with Google.
          </p>
        )}
        <p>
          Pilar stores your languages, goals, schedule, source preferences, lessons, dictionary, writing and
          scores in Neon so you can pick up where you left off. We count lesson requests to limit usage.
          Cloudflare hosts Pilar and processes web requests, including technical information such as your IP
          address.
        </p>
      </section>
      <section>
        <h2>How Pilar makes a lesson</h2>
        <p>
          Cloudflare Workers AI adapts article excerpts using your language settings, goals and review
          material such as saved words. This includes text you paste or articles Pilar fetches from links you
          provide. Leave private details out of goals, text and links. The adapted lesson and source details
          stay in your history, even after a swap.
        </p>
        <p>
          If you request another translation, Cloudflare Workers AI translates the lesson title, words and
          sentences. Pilar saves the translations in Neon and counts these requests separately from lessons.
        </p>
        <p>
          Pilar uses Cloudflare Workers AI to illustrate the main subject of the adapted lesson. When
          available, Pilar fetches a publisher image on its servers and uses Cloudflare Images to resize it
          for use as a visual reference. Workers AI checks the finished drawing against the reading and any
          selected photo. Pilar saves only approved drawings in private Cloudflare R2 storage. Word
          illustrations come from Pilar’s own library.
        </p>
        <p>
          If you leave AI grading on in Practice, Cloudflare Workers AI receives the adapted passage,
          questions, answers, language settings and any writing you submit. Leave out personal details. Pilar
          stores feedback with your quiz result and counts review requests separately from lessons. You can
          turn grading off before completing a lesson.
        </p>
        <p>
          For narration and word timings, Pilar may send the adapted reading and its language to ElevenLabs.
          This can include material you added to a lesson. ElevenLabs may retain the text and audio under its{' '}
          <a href="https://elevenlabs.io/privacy" rel="noreferrer">
            privacy policy
          </a>
          . If ElevenLabs is unavailable or the reading is too long, a speech service on Neon generates the
          recording. Pilar stores lesson recordings in private Cloudflare R2 storage. Pilar never records your
          microphone.
        </p>
        <p>
          Generated lessons can contain mistakes. Check the original article for facts. Choose{' '}
          <strong>Report a problem</strong> below a lesson to flag it for review. Pilar links the issue
          category to your account and lesson so we can review the lesson, including any material you added.
        </p>
      </section>
      <section>
        <h2>Download or delete your data</h2>
        <p>
          Sign in, open <strong>Profile &amp; settings</strong> and choose <strong>Manage my data</strong>.
          Choose <strong>Download learning data</strong> for a JSON file with your tracks, released lessons,
          saved words, writing and quiz results. Audio and image files are excluded.
        </p>
        <p>
          To delete your account, choose <strong>Request account deletion</strong> and confirm. We review
          requests manually. You can cancel there until processing begins. Removing your account deletes your
          library and queues its recordings and images for separate removal. Clearing your browser or signing
          out leaves your account intact.
        </p>
      </section>
      {launch.billing && (
        <section>
          <h2>Pilar Plus and billing</h2>
          <p>
            Stripe handles checkout and stores your payment details. Pilar keeps Stripe customer, checkout and
            subscription identifiers, billing event records and timestamps. We check payment status with
            Stripe to apply your daily request limit. Pilar never stores your card number.
          </p>
          <p>
            To check where subscriptions are available, Pilar uses Cloudflare’s estimate of your country based
            on your IP address. We ask you to confirm your billing country before checkout.
          </p>
          <p>
            To stop renewals, open <strong>Profile &amp; settings</strong>, choose{' '}
            <strong>Membership &amp; billing</strong> and cancel in Stripe. You keep Plus through the end of
            your paid period. Requesting account deletion leaves automatic payments in place. Stripe may
            retain transaction records after you delete your account.
          </p>
        </section>
      )}
      {(launch.portal || launch.sponsor) && (
        <section>
          <h2>{launch.portal ? 'Optional support and sponsors' : 'Sponsors'}</h2>
          {launch.portal && (
            <p>
              Stripe handles billing for optional support. Deleting a Pilar account leaves subscriptions
              active. Use{' '}
              <a href={launch.portal} rel="noreferrer">
                Manage or cancel support
              </a>{' '}
              to stop payments.
            </p>
          )}
          {launch.sponsor && (
            <p>
              Everyone sees the same sponsor. Pilar saves your choice to hide it on this device. If a
              sponsored article is available in your lesson language, you can choose to read it here. Opening
              it sends no information to the sponsor. Choosing the sponsor’s name takes you to their site.
            </p>
          )}
        </section>
      )}
      {launch.contact && (
        <section>
          <h2>Questions or data requests</h2>
          <p>
            Email <a href={'mailto:' + launch.contact}>{launch.contact}</a>. Please leave out passwords and
            verification codes.
          </p>
        </section>
      )}
      <a href="/" className="text-button">
        <ArrowLeft /> Back to Pilar
      </a>
    </main>
  )
}

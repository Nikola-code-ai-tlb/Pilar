import { SiteLanguage, useSite } from '../site'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, BookOpen, ChevronDown, Menu, Pause, Play, X } from 'lucide-react'
import { languages, profiles, isAvailable, sampleLanguages } from '../languages'
import { launch } from '../launch'
import { requestMembership } from '../storage'
import { AccountForm } from './AccountForm'
import { Modal } from './Common'
import recordings from '../content/starters.json'
import '../styles/landing.css'

const samples = ['es', 'fr', 'it', 'de', 'ru']
const available = Object.keys(languages)
  .filter(isAvailable)
  .sort((a, b) => languages[a].localeCompare(languages[b], 'en'))
const links = [
  ['How it works', '#how-it-works'],
  ['Languages', '#languages'],
  ['Membership', '#membership'],
  ['FAQ', '#faq'],
] as const
const steps = [
  [
    'culture',
    'Read what interests you',
    'Choose a topic or bring your own article. Pilar adapts the language to your reading level.',
  ],
  [
    'literature',
    'Listen and look up words',
    'Follow the recording at your own pace. Tap a word for its meaning and save it to your dictionary.',
  ],
  [
    'geography',
    'Practice a little each day',
    'Take a three-question quiz, say a sentence aloud and write a short reply. Each lesson adds a stone to your column.',
  ],
] as const
const questions = [
  [
    'Can I try a lesson without an account?',
    'Yes. Choose a Spanish, French, Italian, German or Russian sample. Your saved words and answers stay in this browser, separate from your account.',
  ],
  [
    'Can I change how fast the narrator reads?',
    'Choose slow, normal or faster playback. You can also repeat one sentence while you practice saying it. Pilar never records your voice.',
  ],
  [
    'Where do the articles come from?',
    'Read adaptations of articles from sources such as BBC News and ScienceDaily, explore books from Project Gutenberg or paste your own text. AI-generated lessons can contain mistakes, so you can open the original source to check details.',
  ],
  [
    'How do daily lessons work?',
    'With a free account, choose a language, level, topic and reading time. Find your next lesson in Pilar each day. You can pause or resume delivery in Track details.',
  ],
] as const

function Listen({ paused }: { paused: boolean }) {
  const { t } = useSite()
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (paused) audio.current?.pause()
  }, [paused])
  return (
    <>
      <audio
        ref={audio}
        preload="none"
        src={recordings.es.native.url}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button
        className="intro-listen"
        onClick={() => {
          const player = audio.current
          if (!player) return
          setFailed(false)
          if (player.paused) void player.play().catch(() => setFailed(true))
          else player.pause()
        }}
      >
        <span>{playing ? <Pause /> : <Play />}</span>
        {t(failed ? 'Retry audio' : playing ? 'Pause Spanish' : 'Hear a sample')}
      </button>
    </>
  )
}

function Languages({ close }: { close: () => void }) {
  const { t, languageName } = useSite()
  return (
    <Modal title={t('Choose a language')} close={close}>
      <div className="flow">
        <p>
          {t('Open a sample to try a lesson. A free account offers all {n} languages.', available.length)}
        </p>
        <ul className="intro-all">
          {available.map((code) => (
            <li key={code}>
              {sampleLanguages.includes(code) ? (
                <a href={'/?sample=' + code}>
                  {languageName(code)} <small>{t('Sample')} ↗</small>
                </a>
              ) : (
                <span>
                  {languageName(code)} <bdi lang={code}>{profiles[code].nativeName}</bdi>
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}

export function Landing({ sessionError = false }: { sessionError?: boolean }) {
  useEffect(() => {
    document.documentElement.dataset.theme = 'light'
  }, [])
  const { t, languageName } = useSite()
  const [menu, setMenu] = useState(false)
  const menuToggle = useRef<HTMLButtonElement>(null)
  const navigation = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!menu) return
    navigation.current?.querySelector('a')?.focus({ preventScroll: true })
    function outside(event: PointerEvent) {
      if (
        !navigation.current?.contains(event.target as Node) &&
        !menuToggle.current?.contains(event.target as Node)
      )
        setMenu(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenu(false)
        menuToggle.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])
  const [dialog, show] = useState<'join' | 'signin' | 'languages' | null>(null)
  const start = (title: string) =>
    launch.connected ? (
      <button className="primary" onClick={() => show('join')}>
        {title} <ArrowRight />
      </button>
    ) : (
      <a href="/?sample=es" className="primary">
        {t('Try a free lesson')} <ArrowRight />
      </a>
    )
  return (
    <div className="intro" id="top">
      <header className="intro-header">
        <div className="intro-width">
          <a className="brand" href="#top">
            <img alt="" src="/pilar.svg" />
            Pilar
          </a>
          <nav ref={navigation} aria-label="Pilar" id="intro-nav" data-open={menu}>
            {links.map(([name, href]) => (
              <a key={href} href={href} onClick={() => setMenu(false)}>
                {t(name)}
              </a>
            ))}
            <SiteLanguage />
          </nav>
          <div className="intro-actions">
            {launch.connected ? (
              <>
                <button className="intro-signin" onClick={() => show('signin')}>
                  {t('Sign in')}
                </button>
                <button className="primary" onClick={() => show('join')}>
                  {t('Get started')}
                </button>
              </>
            ) : (
              <a href="/?reader=1" className="primary">
                {t('Open reader')} <ArrowUpRight size={16} />
              </a>
            )}
            <button
              ref={menuToggle}
              className="icon-button intro-menu"
              aria-label={t('Menu')}
              aria-controls="intro-nav"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      {sessionError && (
        <p role="alert" className="message">
          {t('Couldn’t check your sign-in.')}{' '}
          <button onClick={() => location.reload()}>{t('Try again')}</button>
        </p>
      )}
      <main>
        <section className="intro-width intro-hero">
          <div className="intro-copy">
            <div className="overline">
              <BookOpen /> {t('Daily language reader')}
            </div>
            <h1>
              {t('Learn a language,')} <em>{t('one story at a time.')}</em>
            </h1>
            <p>
              {t(
                'Read short articles at your level, listen along, and tap any word for its meaning. Choose from {n} languages for your daily lesson.',
                available.length,
              )}
            </p>
            <div className="intro-actions">
              {start(t('Start learning free'))}
              <Listen paused={!!dialog} />
            </div>
          </div>
          <img
            className="intro-art"
            width="1536"
            height="1024"
            src="/pilar-coast.webp"
            alt=""
            fetchPriority="high"
          />
        </section>
        <section id="languages" className="intro-languages" aria-label={t('Sample lessons')}>
          <div className="intro-width">
            <h2 className="overline">{t('Try a lesson in')}</h2>
            {samples.map((code) => (
              <a key={code} href={'/?sample=' + code}>
                <span className={'flag flag-' + code} aria-hidden="true" />
                {languageName(code)}
              </a>
            ))}
            <button onClick={() => show('languages')}>
              {t('All {n} languages', available.length)} <ArrowUpRight size={16} />
            </button>
          </div>
        </section>
        <section id="how-it-works" className="intro-width intro-method">
          <h2>{t('How it works')}</h2>
          <div>
            {steps.map(([art, title, body], i) => (
              <article key={art}>
                <img src={'/heroes/' + art + '.webp'} alt="" loading="lazy" width="1440" height="533" />
                <span className="overline">0{i + 1}</span>
                <h3>{t(title)}</h3>
                <p>{t(body)}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="membership" className="intro-membership">
          <div className="intro-width">
            <div>
              <div className="overline">{t('Membership')}</div>
              <h2>{t('Daily lessons are free.')}</h2>
              <p>
                {t(
                  launch.billing
                    ? 'Set up two daily schedules and request up to 5 lessons manually each day. Save words and sync your progress across devices. No card required.'
                    : 'Personalize your readings, build a dictionary and keep your progress across devices. No card required.',
                )}
              </p>
              {start(t('Join free'))}
            </div>
            <div>
              {launch.billing ? (
                <>
                  <div className="overline">Pilar Plus</div>
                  <h3>{t('US$3 a month')}</h3>
                  <p>
                    {t(
                      'Double your daily limit to 10 manual lesson requests. Start a track, swap a reading or request an extra lesson whenever you want a different story. Both plans depend on daily availability.',
                    )}
                  </p>
                  <p>
                    {t(
                      'Available in select countries. Applicable tax included. Renews monthly until you cancel in Membership & billing.',
                    )}
                  </p>
                  <button
                    className="secondary"
                    onClick={() => {
                      requestMembership(true)
                      show('signin')
                    }}
                  >
                    {t('Sign in for Plus')} <ArrowRight />
                  </button>
                </>
              ) : (
                <>
                  <h3>{t('What comes with a free account?')}</h3>
                  <p>
                    {t(
                      'Up to two active schedules and five manual lesson requests per day, subject to daily availability. Review past articles and replay their recordings anytime.',
                    )}
                  </p>
                </>
              )}
              {!launch.connected && (
                <p>
                  {t(
                    'This standalone reader includes five sample languages. Sign-up and daily delivery require a connected version of Pilar.',
                  )}
                </p>
              )}
            </div>
          </div>
        </section>
        <section className="intro-width intro-faq" id="faq">
          <h2>{t('Frequently asked questions')}</h2>
          <div>
            {questions.map(([title, answer]) => (
              <details key={title}>
                <summary>
                  {t(title)}
                  <ChevronDown />
                </summary>
                <p>{t(answer)}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="intro-width">
        <a className="brand" href="#top">
          <img alt="" src="/pilar.svg" />
          Pilar
        </a>
        <a href="/?reader=1">{t('Open reader')}</a>
        {launch.contact && <a href={'mailto:' + launch.contact}>{t('Contact')}</a>}
        <a href="/privacy">{t('Privacy notice')}</a>
      </footer>
      {dialog === 'languages' && <Languages close={() => show(null)} />}
      {(dialog === 'join' || dialog === 'signin') && (
        <Modal
          title={t(dialog === 'join' ? 'Start free daily lessons' : 'Welcome back')}
          close={() => {
            requestMembership(false)
            show(null)
          }}
        >
          <AccountForm
            signUp={dialog === 'join'}
            register={(signUp) => show(signUp ? 'join' : 'signin')}
            googleIssue={false}
          />
        </Modal>
      )}
    </div>
  )
}

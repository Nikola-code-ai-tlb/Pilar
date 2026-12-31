import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, Menu, Moon, Share2, Sun, UserRound, X } from 'lucide-react'
import { SiteLanguage, useSite } from '../site'
import { languages, profiles, isAvailable, sampleLanguages } from '../languages'
import { launch } from '../launch'
import { readSetting, requestMembership, saveSetting } from '../storage'
import { AccountForm } from './AccountForm'
import { Modal } from './Common'
import { LandingReader } from './LandingReader'
import { ReadingGuide, ReaderExamples } from './ReadingGuide'
import '../styles/landing.css'

const Invite = lazy(() => import('./Community').then(({ Invite }) => ({ default: Invite })))
const samples = ['es', 'fr', 'it', 'de', 'ru']
const available = Object.keys(languages)
  .filter(isAvailable)
  .sort((a, b) => languages[a].localeCompare(languages[b], 'en'))

const questions = [
  [
    'What is Pilar?',
    'Pilar is a daily language reader. You read real stories adapted to your level and interests, listen with word-by-word highlighting, tap any word for its meaning, save it to your dictionary, and practice with a short quiz, speaking, and writing.',
  ],
  [
    'What languages are available?',
    'Pilar supports {n} languages. You can try free sample lessons in Spanish, French, Italian, German, and Russian without an account.',
  ],
  [
    'How do I know which level is right for me?',
    'Lessons follow standard CEFR levels from A1 upward. Try an A1 sample like El Partenón, then choose your level when you start a track.',
  ],
  [
    'Does Pilar replace a teacher or a textbook?',
    'Pilar works well both on its own for building a daily reading habit and alongside a teacher or course, giving you steady exposure to real vocabulary, grammar, and audio every day.',
  ],
  [
    'Can I read my own content?',
    'Yes. You can bring your own link or text, and Pilar adapts it into a lesson at your level with audio, tap-to-translate, and practice.',
  ],
] as const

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

function Brand({ footer = false }: { footer?: boolean }) {
  return (
    <a href="#top" className={footer ? 'footer-logo brand' : 'brand-logo'}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 4h16M5 7h14M7 7v11M10.3 7v11M13.7 7v11M17 7v11M5 18h14M4 21h16" />
      </svg>
      <span>Pilar</span>
    </a>
  )
}

function Samples({ open }: { open: () => void }) {
  const { t, locale, languageName } = useSite()
  const list = new Intl.ListFormat(locale, { style: 'short' }).formatToParts(samples)
  return (
    <p className="hero-langs" id="languages">
      {t('Free sample lessons in')}{' '}
      {list.map(({ type, value }) =>
        type === 'element' ? (
          <a key={value} href={'/?sample=' + value} className="lang-link">
            {languageName(value)}
          </a>
        ) : (
          value
        ),
      )}
      .{' '}
      <button className="all-langs" onClick={open}>
        {t('All {n} languages', available.length)}
      </button>
    </p>
  )
}

function Membership({ join, plus }: { join: () => void; plus: () => void }) {
  const { t } = useSite()
  return (
    <section className="pricing-band" id="membership" aria-label={t('Membership')}>
      <div className="intro-width">
        {launch.billing && (
          <div className="pricing-flag" aria-hidden="true">
            <svg width="16" height="11" viewBox="0 0 16 11" fill="none">
              <rect width="16" height="11" rx="1.5" fill="#7d5687" />
              <rect width="7" height="6" rx="1" fill="#a98fae" />
              <path d="M8 2h7M8 4.5h7M1 7h14M1 9.5h14" stroke="#d9c6de" />
            </svg>
          </div>
        )}
        <h2 className="section-display-white">
          {t(launch.billing ? 'Simple pricing' : 'Daily lessons are free.')}
        </h2>
        <p className="pricing-lead">
          {launch.billing && t('Daily lessons are free.') + ' '}
          {t(
            launch.billing
              ? 'Set up two daily schedules and request up to 5 lessons manually each day. Save words and sync your progress across devices. No card required.'
              : 'Personalize your readings, build a dictionary and keep your progress across devices. No card required.',
          )}
        </p>
        {launch.billing ? (
          <>
            <p className="pricing-plus">
              Pilar Plus · {t('US$3 a month')}{' '}
              <button onClick={plus}>
                <span>{t('Sign in for Plus')}</span>
              </button>
            </p>
            <p className="pricing-footnote">
              {t(
                'Double your daily limit to 10 manual lesson requests. Start a track, swap a reading or request an extra lesson whenever you want a different story. Both plans depend on daily availability.',
              )}
              <br />
              {t(
                'Available in select countries. Applicable tax included. Renews monthly until you cancel in Membership & billing.',
              )}
            </p>
          </>
        ) : (
          <>
            {launch.connected && (
              <p className="pricing-plus">
                <button onClick={join}>
                  <span>{t('Join free')}</span>
                </button>
              </p>
            )}
            <p className="pricing-footnote">
              {t(
                'Up to two active schedules and five manual lesson requests per day, subject to daily availability. Review past articles and replay their recordings anytime.',
              )}
              {!launch.connected && (
                <>
                  <br />
                  {t(
                    'This standalone reader includes five sample languages. Sign-up and daily delivery require a connected version of Pilar.',
                  )}
                </>
              )}
            </p>
          </>
        )}
      </div>
    </section>
  )
}

function FAQ() {
  const { t } = useSite()
  return (
    <section className="faq-section" id="faq">
      <div className="intro-width faq-grid">
        <div>
          <h2 className="section-subhead">{t('Frequently asked questions')}</h2>
          {launch.contact && (
            <p className="faq-sub">
              {t('Have a question that isn’t answered here?')}{' '}
              <a href={'mailto:' + launch.contact}>{t('Contact us.')}</a>
            </p>
          )}
        </div>
        <div className="faq-list">
          {questions.map(([question, answer]) => (
            <details className="faq-item" key={question}>
              <summary className="faq-trigger">
                {t(question)}
                <ChevronDown className="faq-chevron" />
              </summary>
              <p className="faq-answer">{t(answer, available.length)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

type Dialog = 'join' | 'signin' | 'languages' | 'invite'

function Header({ open, preview }: { open: (dialog: Dialog) => void; preview: () => void }) {
  const { t } = useSite()
  const [dark, setDark] = useState(() => readSetting('pilar.theme') === 'dark')
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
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

  return (
    <header className="site-header">
      <Brand />
      <nav className="nav-center" id="intro-nav" aria-label="Pilar" data-open={menu} ref={navigation}>
        <a
          href="#reader"
          onClick={() => {
            setMenu(false)
            preview()
          }}
        >
          {t('Daily lesson')}
        </a>
        <a href="/?sample=es&view=dictionary">{t('Dictionary')}</a>
        <a href="/?sample=es&view=history">{t('History')}</a>
        <SiteLanguage />
        <button
          className="nav-invite"
          onClick={() => {
            setMenu(false)
            open('invite')
          }}
        >
          <Share2 className="icon" />
          {t('Invite')}
        </button>
        <a className="intro-menu-link" href="#membership" onClick={() => setMenu(false)}>
          {t('Membership')}
        </a>
        <a className="intro-menu-link" href="#faq" onClick={() => setMenu(false)}>
          {t('FAQ')}
        </a>
      </nav>
      <div className="nav-right">
        <button
          className="icon-btn"
          aria-label={t(dark ? 'Light mode' : 'Dark mode')}
          onClick={() => {
            saveSetting('pilar.theme', dark ? 'light' : 'dark')
            setDark(!dark)
          }}
        >
          {dark ? <Sun className="icon" /> : <Moon className="icon" />}
        </button>
        {launch.connected ? (
          <>
            <button className="nav-signin" onClick={() => open('signin')}>
              {t('Sign in')}
            </button>
            <button
              className="avatar-disc"
              aria-label={t('Get started')}
              title={t('Get started')}
              onClick={() => open('join')}
            >
              <UserRound className="icon" />
            </button>
          </>
        ) : (
          <a className="nav-signin" href="/?reader=1">
            {t('Open reader')}
          </a>
        )}
        <button
          className="intro-menu icon-btn"
          aria-controls="intro-nav"
          aria-expanded={menu}
          aria-label={t('Menu')}
          ref={menuToggle}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  )
}

export function Landing({ sessionError = false }: { sessionError?: boolean }) {
  const { t } = useSite()
  const [dialog, show] = useState<Dialog | null>(null)
  const [preview, setPreview] = useState(true)
  const start = (closing = false) => {
    const className = closing ? 'btn btn-paper' : 'btn btn-primary'
    return launch.connected ? (
      <button className={className} onClick={() => show('join')}>
        {t(closing ? 'Join free' : 'Start learning free')}
      </button>
    ) : (
      <a href="/?sample=es" className={className}>
        {t('Try a free lesson')}
      </a>
    )
  }
  return (
    <div className="intro" id="top">
      <Header open={show} preview={() => setPreview(true)} />
      {sessionError && (
        <p role="alert" className="message">
          {t('Couldn’t check your sign-in.')}{' '}
          <button onClick={() => location.reload()}>{t('Try again')}</button>
        </p>
      )}

      <main>
        <section className="intro-hero">
          <div className="intro-width">
            <h1 className="hero-title">
              {t('Learn a language')}
              <br />
              {t('by reading daily')}
            </h1>
            <p className="hero-sub">
              {t('Read stories adapted to your level and interests.')}
              <br />
              {t('From the news, literature, or your own link or text.')}
            </p>
            <div className="hero-actions">
              {start()}
              <a className="btn btn-ghost" href="#how-it-works">
                {t('How it works')}
              </a>
            </div>
            <Samples open={() => show('languages')} />
          </div>
          <div id="reader">
            {preview ? (
              <LandingReader paused={!!dialog} close={() => setPreview(false)} />
            ) : (
              <button className="btn btn-ghost" onClick={() => setPreview(true)}>
                {t('Free sample')}
              </button>
            )}
          </div>
        </section>
        <ReadingGuide />
        <Membership
          join={() => show('join')}
          plus={() => {
            requestMembership(true)
            show('signin')
          }}
        />
        <ReaderExamples />
        <FAQ />
        <section className="closing-band">
          <div className="intro-width">
            <h2 className="section-display-white">{t('Start learning a language by reading')}</h2>
            <p className="closing-sub">{t('Get a daily lesson based on your level and interests.')}</p>
            <div className="closing-actions">
              {start(true)}
              <a className="btn btn-outline-white" href="/?reader=1">
                {t('Open reader')} <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </section>
      </main>
      <footer className="site-footer" id="contact">
        <div className="intro-width">
          <div className="footer-top">
            <Brand footer />
            <nav className="footer-links">
              <a href="#reader" onClick={() => setPreview(true)}>
                {t('Daily lesson')}
              </a>
              <a href="/?sample=es&view=dictionary">{t('Dictionary')}</a>
              <a href="/?sample=es&view=history">{t('History')}</a>
              <a href="#membership">{t('Membership')}</a>
              <a href="#faq">{t('FAQ')}</a>
            </nav>
          </div>
          <div className="footer-bottom">
            <span>© Pilar</span>
            <a href="/privacy">{t('Privacy notice')}</a>
            {launch.contact && <a href={'mailto:' + launch.contact}>{t('Contact')}</a>}
          </div>
        </div>
      </footer>
      {dialog === 'invite' && (
        <Suspense fallback={null}>
          <Invite language="es" close={() => show(null)} />
        </Suspense>
      )}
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

import { useSite } from '../site'
import { useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, Copy, Heart, Share2, X } from 'lucide-react'
import { accountsEnabled } from '../auth'
import { launch } from '../launch'
import { languages, localGeneration, sampleLanguages } from '../library'
import { readSetting, saveSetting } from '../storage'
import { Modal } from './Common'
import type { ReadingDisplay } from './ReadingTools'

export function SampleBar({
  language,
  join,
  signIn,
  change,
}: {
  language: string
  join: () => void
  signIn: () => void
  change: (code: string) => void
}) {
  const { t, languageName } = useSite()
  return (
    <section className="sample-bar" aria-label="Free sample">
      <div>
        <h2 className="overline accent">{t('Free sample')}</h2>
        <p>{t('Press play to listen. Tap a word to see what it means.')}</p>
      </div>
      <div className="sample-actions">
        <select
          aria-label="Try a sample language"
          value={language}
          onChange={(event) => change(event.target.value)}
        >
          {sampleLanguages.map((code) => (
            <option value={code} key={code}>
              {languageName(code)}
            </option>
          ))}
        </select>
        {accountsEnabled && (
          <>
            <button className="text-button" onClick={signIn}>
              {t('Sign in')}
            </button>
            <button className="primary" onClick={join}>
              {t('Join free')} <ArrowRight />
            </button>
          </>
        )}
      </div>
    </section>
  )
}

export function Invite({ language, close }: { language: string; close: () => void }) {
  const [code, select] = useState(sampleLanguages.includes(language) ? language : 'es')
  const [message, report] = useState('')
  // Only link to a bundled sample. Never copy the open document's query or fragment.
  const link = new URL('/?sample=' + code, launch.origin || location.origin).href
  async function share(native: boolean) {
    report('')
    try {
      if (native) {
        await navigator.share({
          title: 'Pilar',
          text: 'Try this free ' + languages[code] + ' lesson with me.',
          url: link,
        })
      } else {
        await navigator.clipboard.writeText(link)
        report('Link copied')
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') report('Select the link above and copy it manually.')
    }
  }
  return (
    <Modal title="Invite a friend" caption="A lesson to share" close={close}>
      <div className="flow">
        <p>
          Send a free lesson they can read and listen to without signing up. Your own lessons and progress
          stay private.
        </p>
        <label>
          Sample language
          <select
            value={code}
            onChange={(e) => {
              select(e.target.value)
              report('')
            }}
          >
            {sampleLanguages.map((c) => (
              <option value={c} key={c}>
                {languages[c]} · {c === 'ru' ? 'The Acropolis' : 'The Parthenon'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Invitation link
          <input readOnly value={link} onFocus={(e) => e.target.select()} />
        </label>
        {localGeneration() && !launch.origin && <small>This preview link works only on this device.</small>}
        <div className="row">
          <button className="primary" onClick={() => share(false)}>
            {message === 'Link copied' ? <Check /> : <Copy />} Copy link
          </button>
          {typeof navigator.share === 'function' && (
            <button className="secondary" onClick={() => share(true)}>
              <Share2 /> Share
            </button>
          )}
        </div>
        {message && <p role="status">{message}</p>}
      </div>
    </Modal>
  )
}

export function Sponsor({ language, display }: { language: string; display: ReadingDisplay }) {
  const { t, languageName } = useSite()
  const sponsor = launch.sponsor
  const [hidden, hide] = useState(() => readSetting('pilar.hiddenSponsor') === sponsor?.name)
  const [open, setOpen] = useState(false)
  const [translation, select] = useState('')
  if (!sponsor || hidden) return null
  const article = sponsor.articles[language]
  const translations = article?.translations ?? {}
  const codes = Object.keys(translations)
  const shown = codes.filter((code) => translation === 'all' || code === translation)
  return (
    <aside className="sponsor" aria-label={t('Advertisement')}>
      <span className="overline">{t('Advertisement')}</span>
      <button
        className="icon-button"
        aria-label={t('Hide this sponsor')}
        onClick={() => {
          hide(true)
          saveSetting('pilar.hiddenSponsor', sponsor.name)
        }}
      >
        <X />
      </button>
      <a href={sponsor.url} rel="sponsored noopener noreferrer" target="_blank">
        {sponsor.name} <ArrowUpRight size={15} />
      </a>
      <span>{sponsor.message}</span>
      {article && (
        <>
          <div className="sponsor-preview">
            <bdi {...display.target}>{display.text(article.title)}</bdi>
            <small>
              {languageName(language)} · {article.level} · {t('Free extra reading')}
            </small>
          </div>
          <button className="text-button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t(open ? 'Close sponsored article' : 'Read sponsored article')}
          </button>
          {open && (
            <article className="sponsor-article" aria-label={article.title}>
              <h3>
                {t('Advertisement by')} {sponsor.name}
              </h3>
              {codes.length > 0 && (
                <select
                  aria-label={t('Sponsored article translation')}
                  value={translation}
                  onChange={(event) => select(event.target.value)}
                >
                  <option value="">{t('Original only')}</option>
                  {codes.map((code) => (
                    <option value={code} key={code}>
                      {languageName(code)}
                    </option>
                  ))}
                  {codes.length > 1 && <option value="all">{t('Compare all')}</option>}
                </select>
              )}
              {article.paragraphs.map((paragraph, i) => (
                <div key={i}>
                  <p {...display.target}>{display.text(paragraph)}</p>
                  {shown.map((code) => (
                    <div className="translation" key={code}>
                      {shown.length > 1 && <span className="translation-label">{languageName(code)}</span>}
                      <div lang={code} dir="auto">
                        {translations[code][i]}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </article>
          )}
        </>
      )}
    </aside>
  )
}

export function About({ close }: { close: () => void }) {
  return (
    <Modal title="About Pilar" caption="Daily language practice" close={close}>
      <div className="flow about">
        <p>
          Pilar is free. Read articles, listen to recordings and build your dictionary one lesson at a time.
        </p>
        {launch.portal && (
          <section>
            <h3>
              <Heart /> Support Pilar
            </h3>
            {launch.checkout && (
              <>
                <p>
                  Help cover lessons and audio for everyone. This optional subscription renews monthly until
                  you cancel. Everyone gets the same features.
                </p>
                <a className="primary" rel="noreferrer" target="_blank" href={launch.checkout}>
                  Support for {launch.price} / month <ArrowUpRight />
                </a>
              </>
            )}
            <a className="text-button" rel="noreferrer" target="_blank" href={launch.portal}>
              Manage or cancel support <ArrowUpRight />
            </a>
            <small>
              Stripe handles billing. Use your checkout email to manage support. Pausing lessons or signing
              out leaves billing unchanged.
            </small>
          </section>
        )}
        <section>
          <h3>Privacy &amp; lessons</h3>
          <p>
            Sample progress stays in this browser. The Russian demo starts with example answers and saved
            words. A free account has its own library.
          </p>
          <a className="text-button" href="/privacy" target="_blank" rel="noreferrer">
            Privacy notice <ArrowUpRight />
          </a>
          {accountsEnabled && (
            <>
              <p>
                Neon handles sign-in and stores your tracks, lessons, saved words, writing and scores.
                Cloudflare hosts Pilar and stores your recordings. Pilar never records your microphone.
              </p>
              <p>
                To prepare a lesson, Cloudflare Workers AI receives article excerpts, your learning goals,
                language settings and review material. If you leave AI grading on in Practice, it also reviews
                your quiz answers and writing. Generated text can contain mistakes. Check the original article
                for facts.
              </p>
            </>
          )}
          {launch.sponsor && (
            <p>
              After practice you may see an ad. Everyone sees the same sponsor. You can hide it on this
              device. Sponsored articles, when available, open inside Pilar and use no lesson requests.
              Choosing the sponsor’s name opens their site.
            </p>
          )}
          {launch.contact && (
            <p>
              For feedback or data requests, email <a href={'mailto:' + launch.contact}>{launch.contact}</a>.
            </p>
          )}
        </section>
      </div>
    </Modal>
  )
}

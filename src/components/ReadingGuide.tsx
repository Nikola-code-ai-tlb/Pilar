import { BookOpen, ChevronDown, CircleCheck, CircleMinus, Clock3, AlignLeft } from 'lucide-react'
import { useSite } from '../site'
import { starterContent } from '../starter'
import recordings from '../content/starters.json'

const sample = starterContent('es')
const benefits = [
  [
    BookOpen,
    'Vocabulary',
    new Set(sample.words.map((word) => word.lemma)).size,
    'Build vocabulary in context, with phrases and collocations.',
  ],
  [
    AlignLeft,
    'Sentences',
    new Set(sample.words.map((word) => word.source_sentence)).size,
    'Absorb grammar naturally and internalize how sentences are built.',
  ],
  [
    Clock3,
    'Seconds of audio',
    Math.round(recordings.es.native.duration),
    'Read along with audio, learning how words and sentences sound.',
  ],
] as const

// The reader examples show the same bundled lessons that the links open.
const lessons = ['es', 'fr', 'it'].map((code) => ({ code, ...starterContent(code) }))
const french = lessons[1]
const words = french.words.filter((word) => ['marbre', 'musée'].includes(word.lemma))

export function ReadingGuide() {
  const { t } = useSite()
  const steps = [
    [
      t('Read a little every day'),
      t('Read stories adapted to your level and interests.') +
        ' ' +
        t('From the news, literature, or your own link or text.'),
    ],
    [
      t('Pick up new words and phrases'),
      t(
        'Tap any word to see what it means, then save it to your dictionary. Practice with a short quiz, speaking, and writing.',
      ),
    ],
    [
      t('Build your column'),
      t(
        'Every lesson adds a stone. See your progress grow, and revisit any stone to review what you’ve learned.',
      ),
    ],
  ]
  return (
    <>
      <section className="benefits-band">
        <div className="intro-width">
          <h2 className="section-display-white">{t('The benefits of learning by reading')}</h2>
          <div className="benefits-grid">
            {benefits.map(([Icon, label, value, quote]) => (
              <div className="benefit-card" key={label}>
                <div className="benefit-heading">
                  <Icon className="benefit-icon" />
                  <span className="benefit-label">{t(label)}</span>
                  <span className="benefit-count" title={sample.title}>
                    {value}
                  </span>
                </div>
                <p className="benefit-quote">{t(quote)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="statement-section">
        <div className="intro-width">
          <h2 className="statement-headline">
            {t('When you read every day, learning a language becomes second nature.')}
          </h2>
          <p className="statement-copy">
            {t(
              'Pilar makes it easy to stay consistent. Get a daily lesson based on your level and interests. Read, listen, and learn new words.',
            )}
          </p>
        </div>
      </section>
      <section className="how-section" id="how-it-works">
        <div className="intro-width">
          <div className="how-header">
            <h2 className="section-subhead">{t('How it works')}</h2>
            <p className="how-sub">{t('Get a daily lesson tailored to your level and interests')}</p>
          </div>
          <div className="how-grid">
            {steps.map(([title, body], i) => (
              <div className="how-step" key={i}>
                <div className="step-mono">{t('Step {n}', i + 1)}</div>
                <p className="step-quote">“{title}”</p>
                <div className="step-card">
                  <p>{body}</p>
                  <span className="step-minus" aria-hidden="true">
                    <CircleMinus className="icon" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

export function ReaderExamples() {
  const { t, languageName } = useSite()
  return (
    <section className="open-reader-section" id="open-reader">
      <div className="intro-width">
        <div className="open-reader-panel">
          <h2 className="section-subhead">
            <a href="/?reader=1">{t('Open the reader')}</a>
          </h2>
          <p className="open-reader-sub">{t('A simple interface that lets you focus on reading.')}</p>
          <div className="mockup-grid">
            <div className="mockup-col">
              <h3 className="mockup-col-title">{t('Lessons')}</h3>
              <p className="mockup-caption">{t('Daily lessons based on your level and interests')}</p>
              <div className="mockup-pane">
                <div className="pane-head">
                  <div className="pane-head-left">
                    <img className="pane-drawing" loading="lazy" src="/landing/library.webp" alt="" />
                    <span className="pane-head-title">{t('Lessons')}</span>
                  </div>
                  <a className="pane-pill" href="#languages">
                    {t('Sample lessons')} <ChevronDown />
                  </a>
                </div>
                {lessons.map(({ title, translation, code }) => (
                  <a className="pane-list-item" key={code} href={'/?sample=' + code}>
                    <div className="pane-item-top">
                      <span lang={code}>{title}</span>
                      {code === french.code && <CircleCheck />}
                    </div>
                    <div className="pane-item-meta">
                      {t('3 min')} · {languageName(code)}
                    </div>
                    <div className="pane-item-meta" lang="en">
                      {translation}
                    </div>
                  </a>
                ))}
              </div>
            </div>
            <div className="mockup-col">
              <h3 className="mockup-col-title">{t('Reading')}</h3>
              <p className="mockup-caption">{t('Read and listen to articles in your target language')}</p>
              <a className="mockup-pane" href="/?sample=fr">
                <div className="pane-article-title" lang="fr">
                  {french.title}
                </div>
                <div className="pane-article-cat">{t(french.source_topic)}</div>
                <div className="pane-article-stats">
                  A1 · {t('3 min')} · {languageName('fr')}
                </div>
                <div className="pane-article-body" lang="fr">
                  <p>{french.paragraphs[0].text}</p>
                  <p>
                    <span className="pane-muted-sentence">{french.paragraphs[1].text}</span>
                    <span className="mockup-playhead" aria-hidden="true" />
                    {french.paragraphs[2].text}
                  </p>
                </div>
              </a>
            </div>
            <div className="mockup-col">
              <h3 className="mockup-col-title">{t('Dictionary')}</h3>
              <p className="mockup-caption">{t('Save words and phrases, grouped by lesson')}</p>
              <a className="mockup-pane" href="/?sample=fr&view=dictionary">
                <div className="pane-head">
                  <div className="pane-head-left">
                    <img className="pane-drawing" loading="lazy" src="/landing/dictionary.webp" alt="" />
                    <span className="pane-head-title">{t('My dictionary')}</span>
                  </div>
                  <span className="pane-pill">{t('All words')}</span>
                </div>
                <div className="dict-group-label" lang="fr">
                  {french.title}
                </div>
                {words.map((word) => (
                  <div className="dict-entry" key={word.lemma}>
                    <div className="dict-entry-head">
                      <span className="dict-word" lang="fr">
                        {word.word_surface}
                      </span>
                      <span className="dict-date">FR</span>
                    </div>
                    <div className="dict-sub" lang="en">
                      {word.literal_translation} · {word.morphology_note}
                    </div>
                  </div>
                ))}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

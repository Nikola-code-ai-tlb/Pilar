import { useState, useEffect, useRef } from 'react'
import { SiteLanguage, useSite } from './site'
import { Popover } from 'radix-ui'
import {
  BookMarked,
  BookOpen,
  History,
  ChevronDown,
  Check,
  Moon,
  Sun,
  Plus,
  PanelLeft,
  Settings2,
  LogOut,
  ArrowUpRight,
  Landmark,
  Menu,
  X,
  LoaderCircle,
  UserRound,
  Share2,
} from 'lucide-react'
import {
  countLabel,
  languages,
  defaults,
  useLibrary,
  localGeneration,
  sampleTrackId,
  sampleLanguages,
  type Override,
} from './library'
import { accountsEnabled, googleEnabled, signOut, type Session } from './auth'
import { membershipRequested, readSetting, requestMembership, saveSetting } from './storage'
import { profiles, variantFor } from './languages'
import type { Lesson } from './model'
import { Reader } from './components/Reader'
import { Column } from './components/Column'
import { Foundation } from './components/Foundation'
import { Profile } from './components/Profile'
import { Dictionary, Archive } from './components/Lookback'
import { Modal } from './components/Common'
import { CustomSource, useSources } from './components/Sources'
import { About, Invite, SampleBar } from './components/Community'
import { Delivery } from './components/Delivery'
import { launch } from './launch'
import { Membership } from './components/Membership'
import { ExtraLesson, LimitNotice, useAllowance } from './components/ExtraLesson'

const pages = [
  ['Daily lesson', BookOpen],
  ['Dictionary', BookMarked],
  ['History', History],
] as const
type Scene =
  | 'foundation'
  | 'profile'
  | 'column'
  | 'goal'
  | 'custom'
  | 'swap'
  | 'preparing'
  | 'extra'
  | 'join'
  | 'invite'
  | 'about'
  | 'signin'
  | 'google-error'
  | 'membership'
  | null
export default function Workspace({
  session,
  sessionError,
}: {
  session: Session | null
  sessionError: boolean
}) {
  const { t, languageName } = useSite()
  const [sample] = useState(() => {
    const code = new URLSearchParams(location.search).get('sample') || ''
    return !session && sampleLanguages.includes(code) ? code : ''
  })
  const {
    data,
    opening,
    user,
    addTrack,
    openSample,
    delivery,
    requestLesson,
    addTranslation,
    preferences,
    saveWord,
    saveProgress,
    issue,
    setIssue,
  } = useLibrary(session, sample)
  const [page, setPage] = useState(() => {
    const view = sample && new URLSearchParams(location.search).get('view')
    return view === 'dictionary' ? 1 : view === 'history' ? 2 : 0
  })
  const [googleReturn] = useState(() => {
    const result = new URLSearchParams(location.search).get('auth')
    return googleEnabled && (result === 'google' || result === 'google-error')
  })
  const [billingReturn] = useState(() => {
    if (!launch.billing) return ''
    return (
      new URLSearchParams(location.search).get('billing') || (session && membershipRequested() ? 'plans' : '')
    )
  })
  const [scene, show] = useState<Scene>(
    googleReturn && !session ? 'google-error' : billingReturn ? (session ? 'membership' : 'signin') : null,
  )
  const [opened, setOpened] = useState(false)
  const [menu, setMenu] = useState(false)
  const [dark, setDark] = useState(() => readSetting('pilar.theme') === 'dark')
  const [trackId, pick] = useState(() => (sample ? sampleTrackId(sample) : readSetting('pilar.track') || ''))
  const [selected, select] = useState(sample === 'ru' ? 'demo-14' : '')
  const track = data.tracks.find((t) => t.id === trackId) || data.tracks[0] || defaults
  const profile = profiles[track.target_lang]
  const variety = variantFor(track.target_lang, track.language_variant)
  const sampleView =
    !user && (accountsEnabled || !localGeneration() || !!sample || track.id.startsWith('sample-'))
  const editions = data.lessons
    .filter((l) => l.track_id === track.id)
    .sort((a, b) => b.day - a.day || Number(!!a.superseded) - Number(!!b.superseded))
  const lessons = editions.filter((l) => !l.superseded)
  const current = lessons[0]
  const lesson = editions.find((l) => l.id === selected) || current
  const dictionary = data.dictionary.filter((e) => editions.some((l) => e.lesson_id === l.id))
  const completed = data.history.filter((e) => editions.some((l) => e.lesson_id === l.id))
  const days = new Set(
    editions.filter((l) => !l.extra && completed.some((h) => h.lesson_id === l.id)).map((l) => l.day),
  )
  const allowance = useAllowance(user)
  const plans = () => show('membership')
  const notice = <LimitNotice usage={allowance.usage} plans={plans} />
  function extra() {
    if (pending) return show('preparing')
    fail('')
    allowance.refresh()
    show('extra')
  }
  const sources = useSources(track, (v) => preferences(track, v))
  const [pending, setPending] = useState(false)
  const [sourceError, fail] = useState('')
  const request = useRef<AbortController | null>(null)
  function cancel() {
    request.current?.abort()
    if (!user) setPending(false)
    show(null)
  }
  async function choose(choice: Override, mode: 'swap' | 'extra' = 'swap') {
    if (pending) return show('preparing')
    fail('')
    if (choice.connector_id === 'custom') {
      show('custom')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    if (!choice.custom && mode === 'swap') show('swap')
    try {
      const edition = await requestLesson(track, current, choice, mode, controller.signal)
      if (!controller.signal.aborted) navigate(0, mode === 'extra' ? edition?.id : '')
      else if (edition?.extra) setIssue(t('Your extra lesson is ready in History.'))
    } catch (e) {
      if (controller.signal.aborted) {
        if (user) setIssue((e as Error).message)
        return
      }
      if (choice.custom || mode === 'extra') fail((e as Error).message)
      else {
        show(null)
        setIssue((e as Error).message)
      }
    } finally {
      allowance.refresh()
      if (request.current === controller) {
        setPending(false)
        show((scene) => (scene === 'preparing' ? null : scene))
      }
    }
  }
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    saveSetting('pilar.theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    if (!sample && !googleReturn && !billingReturn) return
    if (billingReturn && session) requestMembership(false)
    if (sample) saveSetting('pilar.track', sampleTrackId(sample))
    // Discard OAuth verifier, errors and return flags after the session has settled.
    history.replaceState(history.state, '', '/?reader=1')
  }, [sample, googleReturn, billingReturn, session])
  function navigate(i: number, id = '') {
    setPage(i)
    select(id)
    show(null)
    setOpened(false)
    setMenu(false)
    window.scrollTo(0, 0)
  }
  function switchTrack(id: string, lessonId = '') {
    pick(id)
    saveSetting('pilar.track', id)
    navigate(0, lessonId)
  }
  function openLesson(l: Lesson) {
    navigate(0, l.id)
  }
  if (opening === 'loading')
    return (
      <div className="loading">
        <img src="/pilar.svg" alt="" />
        Opening Pilar…
      </div>
    )
  if (opening === 'failed')
    return (
      <main className="welcome">
        <Landmark />
        <h1 className="page-heading">Library unavailable</h1>
        <p role="alert">
          {issue || 'We couldn’t load your lessons. Try again or sign out and sign back in.'}
        </p>
        <button className="primary" onClick={() => location.reload()}>
          Try again
        </button>
        <button className="text-button" onClick={() => signOut().catch((e) => setIssue(e.message))}>
          <LogOut /> Sign out
        </button>
      </main>
    )
  const nav = (
    <nav aria-label="Main">
      {pages.map(([title, Icon], i) => (
        <button key={title} aria-current={page === i ? 'page' : undefined} onClick={() => navigate(i)}>
          <Icon />
          {t(title)}
        </button>
      ))}
    </nav>
  )
  const column = current && (
    <div className="column-inner">
      <div className="rail-label overline">
        <span />
        {t('My column')}
        <span />
      </div>
      <h2>
        {t('Drum')} {lesson.day} <span>/ {track.total_goal_days}</span>
      </h2>
      <Column
        day={current.day}
        total={track.total_goal_days}
        order={track.architectural_order}
        selected={lesson.day}
        titles={Object.fromEntries(lessons.map((l) => [l.day, l.title]))}
        onSelect={(day) => {
          const l = lessons.find((l) => l.day === day)
          if (l) openLesson(l)
        }}
        goal={track.goal_spec}
        complete={days.size >= track.total_goal_days}
        completedDays={[...days]}
      />
      <div className="order-label">
        <Laurel />
        {track.architectural_order} Order
        <Laurel />
      </div>
      <button className="rail-link" onClick={() => show('goal')}>
        {track.paused ? 'Delivery paused' : t('Track details')} <ArrowUpRight size={15} />
      </button>
    </div>
  )
  return (
    <>
      <header className="masthead">
        <div className="brand-box">
          <Popover.Root open={menu} onOpenChange={setMenu}>
            <Popover.Trigger className="mobile-only icon-button" aria-label="Menu">
              {menu ? <X /> : <Menu />}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                className="popover mobile-menu"
                aria-label="Navigation"
                align="start"
                sideOffset={8}
                collisionPadding={12}
              >
                {current && (
                  <>
                    {nav}
                    <button
                      onClick={() => {
                        setMenu(false)
                        show('column')
                      }}
                    >
                      <PanelLeft />
                      {t('My column')}
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    setMenu(false)
                    show('profile')
                  }}
                >
                  <Settings2 />
                  {t('Settings')}
                </button>
                <button onClick={() => setDark(!dark)}>
                  {dark ? <Sun /> : <Moon />}
                  {dark ? t('Light mode') : t('Dark mode')}
                </button>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <button className="brand" onClick={() => navigate(0)}>
            <img alt="" src="/pilar.svg" />
            Pilar
          </button>
        </div>
        {current && nav}
        <div className="utilities">
          <SiteLanguage />
          <button
            className="invite-trigger"
            title={t('Invite a friend')}
            aria-label={t('Invite a friend')}
            onClick={() => show('invite')}
          >
            <Share2 />
            <span>{t('Invite')}</span>
          </button>
          <Popover.Root open={opened} onOpenChange={setOpened}>
            <Popover.Trigger className="lang-trigger">
              <span
                aria-hidden="true"
                data-code={track.target_lang}
                className={'flag flag-' + track.target_lang}
              />
              <span className="lang-name">{languageName(track.target_lang)}</span>
              <span className="sr-only"> {t('Language tracks')}</span>
              <ChevronDown size={15} />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="end"
                sideOffset={14}
                className="popover track-list"
                collisionPadding={12}
              >
                <div className="overline">{t('Language tracks')}</div>
                {data.tracks.map((t) => (
                  <button key={t.id} onClick={() => switchTrack(t.id)}>
                    <div>
                      <strong>
                        {languageName(t.target_lang)} · {t.baseline_cefr}
                      </strong>
                      <small>
                        {[variantFor(t.target_lang, t.language_variant)?.label, t.path_topic]
                          .filter(Boolean)
                          .join(' · ')}
                        {t.id === 'demo' || t.id.startsWith('sample-')
                          ? ' · Sample'
                          : t.paused
                            ? ' · Paused'
                            : ''}
                      </small>
                    </div>
                    {t.id === track.id && <Check size={18} />}
                  </button>
                ))}
                {(!sampleView || accountsEnabled) && (
                  <button
                    className="accent"
                    onClick={() => {
                      setOpened(false)
                      show(sampleView ? 'join' : 'foundation')
                    }}
                  >
                    <Plus />
                    {sampleView ? 'Start free daily lessons' : t('New track')}
                  </button>
                )}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <span className="rule" />
          <button
            className="icon-button theme"
            aria-label={dark ? t('Light mode') : t('Dark mode')}
            title={dark ? t('Light mode') : t('Dark mode')}
            onClick={() => setDark(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="avatar"
            title="Profile and settings"
            aria-label="Profile and settings"
            onClick={() => show('profile')}
          >
            {user ? session?.user.email?.slice(0, 2).toUpperCase() : <UserRound />}
          </button>
        </div>
      </header>
      {sessionError && !googleReturn && (
        <div className="message" role="alert">
          Could not check your sign-in. <button onClick={() => location.reload()}>Try again</button>
        </div>
      )}
      {issue && (
        <div className="message" role="alert">
          {issue}{' '}
          <button onClick={() => setIssue('')} aria-label="Dismiss">
            <X />
          </button>
        </div>
      )}
      {!scene && notice}
      {!scene && pending && (
        <div className="limit-notice" role="status">
          <LoaderCircle className="spinning" size={16} /> {t('Preparing lesson…')}
        </div>
      )}
      {current ? (
        <div className="layout">
          <aside className="rail">{column}</aside>
          <main>
            {page === 0 && (
              <Reader
                user={user}
                extra={sampleView ? (accountsEnabled ? () => show('join') : undefined) : extra}
                key={lesson.id + ':' + (lesson.audio?.native.url ?? '')}
                {...{ track, lesson, dictionary, saveWord, saveProgress, sources, choose, addTranslation }}
                completed={completed.find((h) => h.lesson_id === lesson.id)}
                today={current.id === lesson.id}
                goToday={() => navigate(0)}
                showColumn={() => show('column')}
                sampleBar={
                  sampleView && (
                    <SampleBar
                      language={track.target_lang}
                      join={() => show('join')}
                      signIn={() => show('signin')}
                      change={(code) => {
                        openSample(code)
                        switchTrack(sampleTrackId(code), code === 'ru' ? 'demo-14' : '')
                      }}
                    />
                  )
                }
                invite={() => show('invite')}
                about={() => show('about')}
              />
            )}
            {page === 1 && (
              <Dictionary
                {...{ dictionary, saveWord, openLesson }}
                language={track.target_lang}
                lessons={editions}
                read={() => navigate(0)}
              />
            )}
            {page === 2 && (
              <Archive
                {...{ completed, openLesson }}
                language={track.target_lang}
                lessons={editions}
                column={() => show('column')}
              />
            )}
          </main>
        </div>
      ) : (
        <main className="welcome">
          <Landmark />
          <h1 className="page-heading">Build your first column</h1>
          <p>Choose a language and a topic. Your first lesson starts today.</p>
          <button className="primary" onClick={() => show('foundation')}>
            Lay the foundation
          </button>
          {user && (
            <button className="text-button" onClick={() => signOut().catch((e) => setIssue(e.message))}>
              <LogOut />
              Sign out
            </button>
          )}
        </main>
      )}
      {scene === 'column' && (
        <Modal title="Your progress" close={() => show(null)}>
          {column}
        </Modal>
      )}
      {scene === 'goal' && (
        <Modal
          title={languages[track.target_lang] + ' · ' + track.baseline_cefr}
          caption="Track details"
          close={() => show(null)}
        >
          <div className="flow">
            <p className="quote">{track.goal_spec}</p>
            {profile && (
              <p>
                <bdi lang={track.target_lang}>{profile.nativeName}</bdi>
                {variety && ' · ' + variety.label}
                <small>{profile.focus}</small>
              </p>
            )}
            <p>
              {track.path_topic} · {countLabel(track.total_goal_days, 'day')}
            </p>
            <p>
              {countLabel(completed.length, 'lesson')} completed · {countLabel(dictionary.length, 'word')}{' '}
              saved
            </p>
            {user && (
              <p>
                {countLabel(track.cron_schedule.minutes, 'minute')} daily at {track.cron_schedule.time} (
                {track.cron_schedule.timezone})
              </p>
            )}
            {user && current.day < track.total_goal_days && <Delivery track={track} change={delivery} />}
            {user && current.day >= track.total_goal_days && <small>All lessons have been delivered.</small>}
            {!user && (
              <small>
                This sample is saved in this browser. Daily delivery requires a connected account.
              </small>
            )}
            <button className="primary" onClick={() => navigate(2)}>
              View history
            </button>
            {(!sampleView || accountsEnabled) && (
              <button className="text-button" onClick={() => show(sampleView ? 'join' : 'foundation')}>
                <Plus />
                {sampleView ? 'Start free daily lessons' : 'Start a new track'}
              </button>
            )}
          </div>
        </Modal>
      )}
      {scene === 'foundation' && (
        <Foundation
          online={!!user}
          notice={notice}
          initialLanguage={
            user && !current ? sampleLanguages.find((code) => sampleTrackId(code) === trackId) : undefined
          }
          close={() => show(null)}
          save={async (t, choice) => {
            await addTrack(t, choice).finally(allowance.refresh)
            switchTrack(t.id)
          }}
        />
      )}
      {scene === 'invite' && <Invite language={track.target_lang} close={() => show(null)} />}
      {scene === 'about' && <About close={() => show(null)} />}
      {scene === 'membership' && user && (
        <Membership user={user} returned={billingReturn || ''} close={() => show(null)} />
      )}
      {scene === 'extra' && (
        <ExtraLesson
          {...{ track, user, plans }}
          close={cancel}
          busy={pending}
          error={sourceError}
          usage={allowance.usage}
          submit={(choice) => choose(choice, 'extra')}
        />
      )}
      {(scene === 'profile' || scene === 'join' || scene === 'signin' || scene === 'google-error') && (
        <Profile
          {...{ session, dark, setDark, sources, choose }}
          current={sampleView ? undefined : current}
          mode={scene}
          membership={() => show('membership')}
          about={() => show('about')}
          close={() => show(null)}
          create={sampleView ? undefined : () => show('foundation')}
        />
      )}
      {!scene && sources.toast}
      {scene === 'custom' && (
        <CustomSource close={cancel} busy={pending} submit={choose} error={sourceError} notice={notice} />
      )}
      {scene === 'preparing' && (
        <Modal title={t('Preparing lesson…')} close={cancel}>
          <p className="row">
            <LoaderCircle className="spinning" /> {t('You can keep reading while we finish your request.')}
          </p>
        </Modal>
      )}
      {scene === 'swap' && (
        <Modal title="Preparing your lesson" caption={'Drum ' + current.day} close={cancel}>
          <div className="flow">
            <p className="row">
              <LoaderCircle className="spinning" />
              Adapting the article and translating each sentence…
            </p>
            <small>
              {user
                ? 'Your previous lesson will stay in History.'
                : 'Local generation can take a few minutes. Your previous lesson will stay in History.'}
            </small>
            {!user && (
              <button className="secondary" onClick={cancel}>
                Cancel
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}

function Laurel() {
  return (
    <svg aria-hidden="true" width="21" height="25" viewBox="0 0 21 25" fill="currentColor">
      <path d="M19 22Q.5 17 7 3" fill="none" stroke="currentColor" strokeWidth=".8" />
      <path d="M7 5Q6 1 10 0Q10 4 7 5M5 10Q1 8 3 4Q6 7 5 10M5 12Q2 13 0 9Q4 9 5 12M8 16Q2 17 1 14Q5 13 8 16M11 19Q7 22 4 19Q8 17 11 19M16 21Q14 25 9 23Q12 20 16 21M6 10Q6 6 10 5Q9 9 6 10M7 14Q6 11 10 9Q10 12 7 14M10 18Q8 14 11 13Q12 15 10 18M14 20Q12 16 14 15Q17 17 14 20" />
    </svg>
  )
}

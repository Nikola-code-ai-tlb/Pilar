import { SiteLanguage, useSite } from '../site'
import { useState } from 'react'
import { CreditCard, LogOut, Plus } from 'lucide-react'
import { accountsEnabled, signOut, type Session } from '../auth'
import { launch } from '../launch'
import type { Override } from '../library'
import type { Lesson } from '../model'
import { AccountForm } from './AccountForm'
import { AccountData } from './AccountData'
import { Modal, ErrorLine, Toggle } from './Common'
import { SourceShelf, type Sources } from './Sources'

export function Profile({
  session,
  sources,
  choose,
  current,
  dark,
  setDark,
  close,
  create,
  mode,
  about,
  membership,
}: {
  session: Session | null
  current?: Lesson
  sources: Sources
  choose: (choice: Override) => void
  dark: boolean
  setDark: (b: boolean) => void
  close: () => void
  create?: () => void
  mode: 'join' | 'signin' | 'profile' | 'google-error'
  about: () => void
  membership: () => void
}) {
  const { t } = useSite()
  const [signUp, register] = useState(mode === 'join')
  const [message, report] = useState('')
  const [busy, setBusy] = useState(false)

  async function logout() {
    setBusy(true)
    report('')
    try {
      await signOut()
    } catch (error) {
      report((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={
        mode === 'profile' ? t('Profile & settings') : signUp ? 'Start free daily lessons' : 'Welcome back'
      }
      close={close}
    >
      <div className="flow profile">
        {mode === 'profile' && (
          <div className="row justify-between">
            {t('Dark mode')} <Toggle name={t('Dark mode')} checked={dark} change={setDark} />
          </div>
        )}
        {mode === 'profile' && <SiteLanguage full />}
        {session && (
          <>
            <div className="account-summary">
              <p>{session.user.email}</p>
              <button className="text-button" disabled={busy} onClick={logout}>
                <LogOut />
                {busy ? 'Signing out…' : t('Sign out')}
              </button>
            </div>
            <ErrorLine error={message} />
            {launch.billing && (
              <button className="secondary" onClick={membership}>
                <CreditCard /> {t('Membership & billing')}
              </button>
            )}
            <AccountData user={session.user.id} />
          </>
        )}
        {current && (
          <div>
            <SourceShelf sources={sources} choose={choose} />
            <small>Preferences apply to this track. Pick a card to replace today’s reading.</small>
          </div>
        )}
        {create && (
          <button className="primary" onClick={create}>
            <Plus />
            {t('New track')}
          </button>
        )}
        {sources.toast}
        {!session &&
          (accountsEnabled ? (
            <AccountForm signUp={signUp} register={register} googleIssue={mode === 'google-error'} />
          ) : (
            <p>Sample lessons, saved words and writing are stored in this browser.</p>
          ))}
        <button className="text-button privacy-link" onClick={about}>
          {launch.portal ? 'Support Pilar & privacy' : t('About & privacy')}
        </button>
        {!session && mode === 'profile' && (
          <a className="text-button" href="/">
            Pilar home
          </a>
        )}
      </div>
    </Modal>
  )
}

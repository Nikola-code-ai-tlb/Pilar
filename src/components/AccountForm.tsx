import { useState } from 'react'
import {
  accountError,
  googleEnabled,
  openAccount,
  resetPassword,
  sendCode,
  signInWithGoogle,
  signOut,
  verifySessionEmail,
} from '../auth'
import { ErrorLine } from './Common'

type Step = 'credentials' | 'verify' | 'forgot' | 'reset'
type Method = 'google' | 'email'
const googleFailure = 'Google sign-in didn’t finish. Try again or use your email.'

type AccountFormProps =
  | { signUp: boolean; register: (value: boolean) => void; googleIssue: boolean }
  | { verificationEmail: string }

export function AccountForm(props: AccountFormProps) {
  const signedIn = 'verificationEmail' in props
  const signUp = !signedIn && props.signUp
  const [step, setStep] = useState<Step>(signedIn ? 'verify' : 'credentials')
  const [email, setEmail] = useState(signedIn ? props.verificationEmail : '')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [pending, setPending] = useState<Method | null>(null)
  const busy = !!pending
  const [error, setError] = useState<{ method: Method; message: string } | null>(
    !signedIn && props.googleIssue ? { method: 'google', message: googleFailure } : null,
  )
  const [notice, setNotice] = useState('')
  const credentials = step === 'credentials'
  const needsCode = step === 'verify' || step === 'reset'
  const action = {
    credentials: signUp ? 'Create account' : 'Sign in',
    verify: 'Verify email',
    forgot: 'Send code',
    reset: 'Reset password',
  }[step]

  function changeStep(next: Step, message = '') {
    setError(null)
    setNotice(message)
    setCode('')
    if (next !== 'verify') setPassword('')
    setStep(next)
  }

  async function run(task: () => Promise<void>, fallback?: string, method: Method = 'email') {
    if (busy) return
    setPending(method)
    setError(null)
    setNotice('')
    try {
      await task()
    } catch (err) {
      setError({ method, message: accountError(err, fallback) })
    } finally {
      setPending(null)
    }
  }

  async function submit() {
    const address = email.trim()
    if (signedIn) {
      await verifySessionEmail(address, code)
      setCode('')
      setNotice('Email verified. If your library doesn’t open, sign out and sign back in.')
    } else if (step === 'forgot') {
      await sendCode(address, true)
      changeStep('reset')
    } else if (step === 'reset') {
      await resetPassword(address, code, password)
      changeStep('credentials', 'Password updated. Sign in with your new password.')
    } else {
      const result = await openAccount(address, password, signUp, step === 'verify' ? code : undefined)
      if (result === 'verify') changeStep('verify')
    }
  }

  async function resend() {
    await sendCode(email.trim(), step === 'reset')
    setCode('')
    setNotice('Check your inbox for a new code.')
  }

  return (
    <form
      className="flow account-form"
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault()
        run(submit)
      }}
    >
      {credentials && (
        <>
          <p>
            {signUp ? (
              <>
                Get daily lessons at your level. No card required. Sample progress stays on this device.{' '}
                <a className="accent underline" href="/privacy" target="_blank" rel="noreferrer">
                  Privacy notice
                </a>
              </>
            ) : (
              'Sign in to sync your lessons, saved words and progress across devices.'
            )}
          </p>
          {googleEnabled && (
            <>
              <button
                className="google-sign-in"
                aria-busy={pending === 'google'}
                type="button"
                disabled={busy}
                onClick={() => run(signInWithGoogle, googleFailure, 'google')}
              >
                <img src="/google-sign-in.png" width="180" height="40" alt="Sign in with Google" />
              </button>
              {pending === 'google' && (
                <p className="text-center" role="status">
                  Opening Google…
                </p>
              )}
              {error?.method === 'google' && <ErrorLine error={error.message} />}
              <span className="account-divider">or use email</span>
            </>
          )}
        </>
      )}
      {step === 'forgot' && <p>Enter your account email to get a password reset code.</p>}
      {needsCode ? (
        <label>
          {step === 'verify'
            ? 'Enter the code sent to ' + email + '.'
            : 'If there’s an account for ' + email + ', enter the reset code we sent.'}
          <input
            required
            autoFocus
            disabled={busy}
            name="code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]+"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
      ) : (
        <label>
          Email
          <input
            required
            disabled={busy}
            name="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
      )}
      {(credentials || step === 'reset') && (
        <div>
          <div className="account-label">
            <label htmlFor="account-password">{step === 'reset' ? 'New password' : 'Password'}</label>
            {credentials && !signUp && (
              <button
                className="text-button"
                type="button"
                disabled={busy}
                onClick={() => changeStep('forgot')}
              >
                Forgot password?
              </button>
            )}
          </div>
          <input
            id="account-password"
            required
            disabled={busy}
            name="password"
            minLength={signUp || step === 'reset' ? 8 : undefined}
            maxLength={128}
            type="password"
            autoComplete={signUp || step === 'reset' ? 'new-password' : 'current-password'}
            placeholder={signUp || step === 'reset' ? 'At least 8 characters' : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
      )}
      {error?.method === 'email' && <ErrorLine error={error.message} />}
      {notice && <p role="status">{notice}</p>}
      <button className="primary" disabled={busy}>
        {pending === 'email' ? 'Please wait…' : action}
      </button>
      <div className="account-actions">
        {needsCode && (
          <button type="button" className="text-button" disabled={busy} onClick={() => run(resend)}>
            Resend code
          </button>
        )}
        {signedIn ? (
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => run(signOut, 'Could not sign out. Check your connection and try again.')}
          >
            Sign out
          </button>
        ) : (
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => {
              if (credentials) props.register(!signUp)
              changeStep('credentials')
            }}
          >
            {credentials ? (signUp ? 'Sign in instead' : 'Create an account') : 'Back'}
          </button>
        )}
      </div>
    </form>
  )
}

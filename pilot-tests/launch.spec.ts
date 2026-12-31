import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { lessons } from '../src/content'
import { jwt, password, session, test, testToken, track, user } from './connected'

test('a connected reading credits only confirmed ElevenLabs narration in the title', async ({
  pilot,
  page,
}) => {
  pilot.account = 'existing'
  await page.setViewportSize({ width: 320, height: 740 })
  let credited = true
  await page.route('**/api/state*', async (route) => {
    const native = { ...lessons[0].audio!.native, provider: credited ? 'elevenlabs' : undefined }
    const audio = credited ? { native, slow: { ...native, playbackRate: 0.75 } } : lessons[0].audio
    await route.fulfill({
      json: {
        tracks: [track],
        lessons: [{ ...lessons[0], track_id: track.id, audio }],
        dictionary: [],
        history: [],
      },
    })
  })
  await page.goto('/?reader=1')
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toContainText(lessons[0].title)
  const credit = heading.getByText('Narration by elevenlabs.io', { exact: true })
  await expect(credit).toBeVisible({ timeout: 3500 })
  await expect(credit).toHaveAttribute('lang', 'en')
  await expect(credit).toHaveAttribute('dir', 'ltr')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  credited = false
  await page.reload()
  await expect(heading).toHaveText(lessons[0].title)
  await expect(credit).toHaveCount(0)
})

test('connected profiles expose all target languages and keep the chosen dialect', async ({
  pilot,
  page,
}) => {
  pilot.account = 'new'
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: 'Lay the foundation' }).click()
  const dialog = page.getByRole('dialog')
  const target = dialog.getByLabel('Target language')
  await expect(target.locator('option:enabled')).toHaveCount(18)
  await target.selectOption('ar')
  await expect(dialog.getByLabel('Add a known language').locator('[value="ar"]')).toHaveCount(0)
  const variety = dialog.getByLabel('Language variety')
  await variety.selectOption('ar-EG')
  const label = await variety.locator('option:checked').innerText()
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await expect(dialog.locator('.summary')).toContainText(label)
  const request = page.waitForRequest('**/api/tracks')
  await dialog.getByRole('button', { name: 'Start Drum 1' }).click()
  expect((await request).postDataJSON().track).toMatchObject({ target_lang: 'ar', language_variant: 'ar-EG' })
})

test('@beta email verification, first lesson and reload work on a phone without other providers', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?reader=1&auth=google-error')
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Join free' }).click()
  await expect(dialog).not.toContainText('Google')
  await expect(dialog.getByRole('button', { name: /google/i })).toHaveCount(0)
  await dialog.getByLabel('Email').fill(user.email)
  await dialog.getByLabel('Password').fill(password)
  await dialog.getByRole('button', { name: 'Create account' }).click()
  const code = dialog.getByLabel(/Enter the code/)
  await code.fill('111111')
  await dialog.getByRole('button', { name: 'Verify email' }).click()
  await expect(dialog.getByRole('alert')).toContainText('invalid or expired')
  await code.fill('123456')
  await dialog.getByRole('button', { name: 'Verify email' }).click()
  await page.getByRole('button', { name: 'Lay the foundation' }).click()
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await dialog.getByRole('button', { name: 'Start Drum 1' }).click()
  const lesson = page.getByRole('heading', { name: lessons[0].title })
  await expect(lesson).toBeVisible()
  await page.reload()
  await expect(lesson).toBeVisible()
  await page.getByRole('button', { name: 'About & privacy' }).click()
  await expect(dialog.locator('a[href*="stripe.com"]')).toHaveCount(0)
  await expect(dialog.getByRole('link', { name: 'Privacy notice' })).toBeVisible()
})

test('@beta learning export, confirmed removal request and cancellation persist', async ({ page, pilot }) => {
  pilot.account = 'existing'
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/?reader=1')
  const profile = page.getByRole('button', { name: 'Profile and settings' })
  await profile.click()
  const dialog = page.getByRole('dialog')
  const manage = dialog.getByRole('button', { name: 'Manage my data' })
  await manage.click()
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download learning data' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('pilar-learning-data.json')
  const raw = await readFile(await file.path(), 'utf8')
  expect(raw).not.toContain(jwt)
  expect(raw).not.toContain(session.session.token)
  expect(JSON.parse(raw).library.lessons[0].track_id).toBe(track.id)
  await dialog.getByRole('button', { name: 'Request account deletion' }).click()
  const send = dialog.getByRole('button', { name: 'Send deletion request' })
  await expect(send).toBeDisabled()
  await dialog.getByLabel('Type DELETE to confirm').fill('DELETE')
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await send.click()
  await expect(dialog.getByRole('status')).toContainText('waiting for review')
  await page.reload()
  await profile.click()
  await manage.click()
  await dialog.getByRole('button', { name: 'Cancel deletion request' }).click()
  await expect(dialog.getByRole('status')).toContainText('canceled')
})

test('@beta lesson reports send only the category and lesson identifier', async ({ page, pilot }) => {
  pilot.account = 'existing'
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: 'Report a problem' }).click()
  await page.getByLabel('What went wrong?').selectOption('translation')
  await page.getByRole('button', { name: 'Send report' }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('review this lesson')
  expect(pilot.requests).toEqual([{ lesson_id: lessons[0].id, reason: 'translation' }])
})

test('@beta a pre-existing unverified session can finish verification before loading the library', async ({
  page,
  pilot,
}) => {
  pilot.account = 'unverified'
  await page.goto('/?reader=1')
  await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible()
  await page.getByRole('button', { name: 'Resend code' }).click()
  await page.getByLabel(/Enter the code/).fill('123456')
  await page.getByRole('button', { name: 'Verify email' }).click()
  await expect(page.getByRole('heading', { name: 'Build your first column' })).toBeVisible()
})

test('a guest joins free through email verification and starts with a separate library', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?sample=es')
  await page.getByRole('button', { name: 'Join free' }).click()
  const dialog = page.getByRole('dialog', { name: 'Start free daily lessons' })
  await expect(dialog).toContainText('No card required')
  await expect(dialog.getByRole('link')).toHaveCount(1)
  const notice = dialog.getByRole('link', { name: 'Privacy notice' })
  await expect(notice).toHaveAttribute('href', '/privacy')
  await expect(notice).toHaveAttribute('rel', /noreferrer/)
  await dialog.getByLabel('Email').fill(user.email)
  const opened = page.waitForEvent('popup')
  await notice.click()
  const privacy = await opened
  await expect(privacy.getByRole('link', { name: 'feedback@example.test' })).toHaveAttribute(
    'href',
    'mailto:feedback@example.test',
  )
  await privacy.close()
  await expect(dialog.getByLabel('Email')).toHaveValue(user.email)
  await dialog.getByLabel('Password').fill(password)
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await dialog.getByRole('button', { name: 'Resend code' }).click()
  await expect(dialog.getByRole('status')).toContainText('new code')
  await dialog.getByLabel(/Enter the code/).fill('123456')
  await dialog.getByRole('button', { name: 'Verify email' }).click()
  await expect(page.getByRole('heading', { name: 'Build your first column' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lay the foundation' })).toBeEnabled()
  await page.getByRole('button', { name: 'Lay the foundation' }).click()
  await expect(page.getByLabel('Target language')).toHaveValue('es')
  await expect(page.getByRole('button', { name: 'A1', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('Google uses a fixed return URL and restores the account through the Neon verifier', async ({
  page,
  baseURL,
}) => {
  await page.goto('/?reader=1&next=https://outside.example.test/#private')
  await page.getByRole('button', { name: 'Join free' }).click()
  await page.getByRole('button', { name: 'Sign in with Google' }).click()
  await expect(page.getByRole('heading', { name: lessons[0].title })).toBeVisible()
  await expect(page).toHaveURL(baseURL + '/?reader=1')
  await page.reload()
  await expect(page.getByRole('heading', { name: lessons[0].title })).toBeVisible()
})

test('a canceled Google login returns to email sign-in without exposing provider details', async ({
  page,
  baseURL,
}) => {
  await page.goto('/?reader=1&auth=google-error&error=access_denied&error_description=private&state=private')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('Google sign-in')
  await expect(dialog).not.toContainText('private')
  await expect(dialog.getByLabel('Email')).toBeEnabled()
  await expect(page).toHaveURL(baseURL + '/?reader=1')
})

test('a new Google account opens onboarding and can sign out on a small phone', async ({
  page,
  pilot,
  baseURL,
}) => {
  pilot.googleAccount = 'new'
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Start learning free' }).click()
  const dialog = page.getByRole('dialog')
  const button = dialog.getByRole('button', { name: 'Sign in with Google' })
  await expect(button).toBeInViewport()
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await button.click()
  await expect(page.getByRole('heading', { name: 'Build your first column' })).toBeVisible()
  await expect(page).toHaveURL(baseURL + '/?reader=1')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('button', { name: 'Join free' })).toBeVisible()
})

test('an unavailable Google provider gives a safe error and allows email sign-in', async ({ page }) => {
  await page.route('**/auth/sign-in/social', (route) =>
    route.fulfill({ status: 400, json: { code: 'PROVIDER_NOT_FOUND', message: 'private details' } }),
  )
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Sign in with Google' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Google sign-in')
  await expect(dialog).not.toContainText('private details')
  await dialog.getByLabel('Email').fill(user.email)
  await dialog.getByLabel('Password', { exact: true }).fill(password)
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: lessons[0].title })).toBeVisible()
})

test('a Google return without a session never opens an account', async ({ page, baseURL }) => {
  await page.goto('/?reader=1&auth=google&neon_auth_session_verifier=expired')
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Google sign-in')
  await expect(page).toHaveURL(baseURL + '/?reader=1')
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled()
})

test('a returning learner can finish email verification after leaving signup', async ({ page }) => {
  await page.route('**/auth/sign-in/email', (route) =>
    route.fulfill({ status: 403, json: { code: 'EMAIL_NOT_VERIFIED' } }),
  )
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Email').fill(user.email)
  await dialog.getByLabel('Password', { exact: true }).fill(password)
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
  await dialog.getByLabel(/Enter the code/).fill('123456')
  await dialog.getByRole('button', { name: 'Verify email' }).click()
  await expect(page.getByRole('heading', { name: 'Build your first column' })).toBeVisible()
})

test('a blocked session cookie leaves the form open with recovery instructions', async ({ page }) => {
  await page.route('**/auth/sign-in/email', (route) =>
    route.fulfill({ json: { token: session.session.token, user, redirect: false } }),
  )
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Email').fill(user.email)
  await dialog.getByLabel('Password', { exact: true }).fill(password)
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('cookies')
  await expect(dialog.getByLabel('Email')).toBeEnabled()
})

test('an unavailable library offers a retry instead of onboarding a returning learner', async ({
  page,
  pilot,
}) => {
  pilot.account = 'existing'
  await page.route('**/api/state', (route) => route.fulfill({ status: 503, json: {} }))
  await page.goto('/?reader=1')
  await expect(page.getByRole('heading', { name: 'Library unavailable' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lay the foundation' })).toHaveCount(0)
  await page.unroute('**/api/state')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: lessons[0].title })).toBeVisible()
})

test('a fallback token for a different account never reaches the library', async ({ page, pilot }) => {
  pilot.account = 'existing'
  let requests = 0
  let token = testToken('00000000-0000-4000-8000-000000000099')
  await page.route('**/auth/get-session', (route) => route.fulfill({ json: session }))
  await page.route('**/auth/token', (route) => route.fulfill({ json: { token } }))
  await page.route('**/api/state', (route) => {
    requests++
    return route.fallback()
  })
  await page.goto('/?reader=1')
  await expect(page.getByRole('heading', { name: 'Library unavailable' })).toBeVisible()
  expect(requests).toBe(0)
  token = jwt
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: lessons[0].title })).toBeVisible()
})

test('signup opens a new library immediately when verification is disabled', async ({ page, pilot }) => {
  pilot.verifyOnSignup = false
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: 'Join free' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Email').fill(user.email)
  await dialog.getByLabel('Password').fill(password)
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Build your first column' })).toBeVisible()
  await expect(dialog).toHaveCount(0)
})

test('sign-in survives reload and sign-out restores the separate guest library', async ({ page }) => {
  await page.goto('/?sample=es')
  const profile = page.getByRole('button', { name: 'Profile and settings' })
  const dialog = page.getByRole('dialog')
  const signIn = dialog.getByRole('button', { name: 'Sign in', exact: true })
  const savedWord = page.locator('[data-token-index="0"]')
  await savedWord.click()
  await page.getByText('Save to dictionary').click()
  await expect(page.getByText('Saved to dictionary')).toBeVisible()
  await page.keyboard.press('Escape')
  await profile.click()
  await dialog.getByLabel('Email').fill(user.email)
  await dialog.getByLabel('Password').fill('wrong-password')
  await signIn.click()
  await expect(dialog.getByRole('alert')).toContainText(/email or password/i)
  await expect(dialog).not.toContainText('Internal provider details')
  await dialog.getByLabel('Password').fill(password)
  await signIn.click()
  const lesson = page.getByRole('heading', { name: lessons[0].title })
  await expect(lesson).toBeVisible()
  await expect(savedWord).not.toHaveAttribute('data-saved', 'true')
  await page.reload()
  await expect(lesson).toBeVisible()
  await profile.click()
  await expect(dialog).toContainText(user.email)
  await dialog.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByLabel('Try a sample language')).toHaveValue('es')
  await expect(savedWord).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Join free' })).toBeVisible()
  await expect(lesson).toHaveCount(0)
})

test('password recovery rejects an invalid code and accepts the new password after reset', async ({
  page,
}) => {
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Forgot password?' }).click()
  await dialog.getByLabel('Email').fill(user.email)
  await dialog.getByRole('button', { name: 'Send code' }).click()
  const code = dialog.getByLabel(/code/i)
  const reset = dialog.getByRole('button', { name: 'Reset password' })
  const replacement = 'replacement-for-these-tests'
  await code.fill('000000')
  await dialog.getByLabel('New password').fill(replacement)
  await reset.click()
  await expect(dialog.getByRole('alert')).toContainText(/code/i)
  await expect(dialog).not.toContainText('Internal provider details')
  await code.fill('654321')
  await dialog.getByLabel('New password').fill(replacement)
  await reset.click()
  await expect(dialog.getByLabel('Password', { exact: true })).toHaveValue('')
  await dialog.getByLabel('Email').fill(user.email)
  await dialog.getByLabel('Password', { exact: true }).fill(replacement)
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: lessons[0].title })).toBeVisible()
})

test('delivery persists across reloads and a failed resume keeps the track paused', async ({
  page,
  pilot,
}) => {
  pilot.account = 'existing'
  await page.goto('/?reader=1')
  await expect(page.getByRole('heading', { name: lessons[0].title })).toBeVisible()
  await page.getByRole('button', { name: 'Track details' }).click()
  const dialog = page.getByRole('dialog')
  const pause = dialog.getByRole('button', { name: 'Pause daily lessons' })
  const resume = dialog.getByRole('button', { name: 'Resume daily lessons' })
  await pause.click()
  await expect(resume).toBeEnabled()
  await page.reload()
  await page.getByRole('button', { name: 'Delivery paused' }).click()
  pilot.deliveryError = 'Pause a track before scheduling another. You can have two active tracks.'
  await resume.click()
  await expect(dialog.getByRole('alert')).toHaveText(pilot.deliveryError)
  await expect(resume).toBeEnabled()
  pilot.deliveryError = ''
  await resume.click()
  await expect(pause).toBeEnabled()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  expect(pilot.requests).toEqual([true, false, false].map((paused) => ({ track_id: track.id, paused })))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Track details' })).toBeVisible()
})

test('the footer offers optional monthly support, cancellation and privacy details', async ({ page }) => {
  await page.goto('/?reader=1')
  const footer = page.locator('footer')
  await expect(footer.getByRole('button', { name: 'Invite a friend' })).toBeVisible()
  await footer.getByRole('button', { name: 'Support Pilar & privacy' }).click()
  const about = page.getByRole('dialog', { name: 'About Pilar' })
  await expect(about).toContainText('renews monthly until you cancel')
  await expect(about).toContainText('Everyone gets the same features')
  await expect(about).toContainText('Everyone sees the same sponsor')
  for (const [name, href] of [
    ['Support for USD 3 / month', 'https://buy.stripe.com/test_pilar'],
    ['Manage or cancel support', 'https://billing.stripe.com/p/login/test_pilar'],
  ]) {
    const link = about.getByRole('link', { name })
    await expect(link).toHaveAttribute('href', href)
    await expect(link).toHaveAttribute('rel', /noreferrer/)
    await expect(link).toHaveAttribute('target', '_blank')
  }
  await expect(about.getByRole('link', { name: 'feedback@example.test' })).toHaveAttribute(
    'href',
    'mailto:feedback@example.test',
  )
})

test('a single ad follows completed practice and stays hidden once dismissed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?reader=1')
  const ad = page.getByRole('complementary', { name: 'Advertisement' })
  const practice = page.getByRole('tab', { name: 'Practice' })
  await expect(practice).toBeVisible()
  await expect(ad).toHaveCount(0)
  await practice.click()
  for (const [index, question] of lessons[13].questions.entries())
    await page.locator('.practice fieldset').nth(index).getByRole('button').nth(question.answer).click()
  await expect(ad).toHaveCount(0)
  await page.getByRole('button', { name: 'Complete lesson' }).click()
  await expect(ad).toBeVisible()
  await expect(ad).toContainText('Bilingual stories for language learners.')
  const sponsor = ad.getByRole('link', { name: 'Sample Press' })
  await expect(sponsor).toHaveAttribute('href', 'https://sponsor.example.test/books')
  await expect(sponsor).toHaveAttribute('rel', 'sponsored noopener noreferrer')
  const open = ad.getByRole('button', { name: 'Read sponsored article' })
  await expect(open).toHaveAttribute('aria-expanded', 'false')
  await expect(ad.getByRole('article')).toHaveCount(0)
  await open.click()
  const article = ad.getByRole('article')
  await expect(article).toContainText('Advertisement by Sample Press')
  await expect(article).toContainText('Вчера Лена взяла две книги.')
  await expect(article).not.toContainText('Yesterday Lena')
  const translations = article.getByLabel('Sponsored article translation')
  await translations.selectOption('es')
  await expect(article).toContainText('Hoy los lee en el parque.')
  await translations.selectOption('all')
  await expect(article).toContainText('Yesterday Lena borrowed two books.')
  await expect(article).toContainText('Ayer Lena tomó prestados dos libros.')
  await expect(article.locator('a, img, iframe')).toHaveCount(0)
  await ad.getByRole('button', { name: 'Close sponsored article' }).click()
  await expect(article).toHaveCount(0)
  await page.getByRole('tab', { name: 'Reading' }).click()
  await expect(ad).toBeHidden()
  await practice.click()
  await ad.getByRole('button', { name: 'Hide this sponsor' }).click()
  await expect(ad).toHaveCount(0)
  await page.reload()
  await practice.click()
  await expect(page.getByText(/Drum 14 complete/)).toBeVisible()
  await expect(ad).toHaveCount(0)
})

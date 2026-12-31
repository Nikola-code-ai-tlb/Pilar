# Google sign-in

Pilar uses the existing Neon Auth session for both Google and email accounts. A learner can choose **Sign in with Google** in either the signup or sign-in form. New accounts start with track setup. Existing accounts return to their library. A canceled sign-in offers email and a retry. The Worker checks the signed session and account before serving private data.

## Configure a branch

Use a dedicated production OAuth client and a separate development branch for local testing. Disable localhost in production. Configure a dedicated SMTP sender and verify email delivery before deploying.

1. In Neon, select the intended branch. In **Settings → Auth**, copy the Google callback URI for that branch. It ends with `/auth/callback/google`.
2. In Google Cloud, set up the app’s consent screen and a **Web application** OAuth client for Pilar. Use the exact Neon callback as an authorized redirect URI, including the database name. For example, `https://ep-example.neonauth.us-east-2.aws.neon.tech/neondb/auth/callback/google`. If asked for JavaScript origins, add the app’s origin and any required Neon Auth origin. Confirm the intended audience and publish the consent screen before inviting the public. See [Neon’s OAuth setup](https://neon.com/docs/auth/guides/setup-oauth).
3. Store the client ID and secret in Neon Auth for that branch. Use a standard provider with Pilar’s own credentials in production. Shared Google keys are for internal development only. Never put client secrets into Vite settings or command history.
4. Add the exact HTTPS site origin to Neon’s trusted domains, without a path or trailing slash. Disable localhost on the production branch. Keep separate credentials and a separate branch for development. Google redirects the browser to Neon. Neon returns the browser to the current site at `/?reader=1&auth=google` or `/?reader=1&auth=google-error`.
5. Follow [Neon’s production checklist](https://neon.com/docs/auth/production-checklist), including a custom SMTP sender and the app name. Use email verification by code at signup. Turn off duplicate automatic sends on login and enable session revocation on password reset.

## Enable and check

For local testing use the [connected development settings](backend.md#connected-development) and `pnpm dev:connected`. This mode uses real accounts. For production set the public flags in the ignored `.env.production.local`, substituting the actual origin and a monitored support inbox.

```dotenv
VITE_GOOGLE_AUTH=true
VITE_PILAR_ORIGIN=https://pilar.example.org
VITE_CONTACT_EMAIL=support@example.org
```

With the Neon CLI signed in and linked to the intended branch, run `pnpm production:auth`. The check reads provider settings and reports warning names without printing keys. Exit status 1 means the settings could not be read. Exit status 2 means a setting needs attention. The check cannot verify Google’s consent screen or email delivery.

Run `pnpm test:pilot` for simulated Google and email flows, `pnpm test:beta` for the email-only build, and `pnpm build:production` to package the connected release. The standalone sample and email-only beta hide Google.

Before launch, test the real redirect in a clean desktop and mobile browser with an authorized test user. Verify the consent screen identifies Pilar. Check cancellation, first login, reload, sign-out, a returning user’s library, and a second account’s isolation. Confirm the address bar returns to `/?reader=1` without any verifier or error details. Also test email fallback, verification and password reset in a real inbox. If cookies are blocked, check the session in the intended browser before inviting readers.

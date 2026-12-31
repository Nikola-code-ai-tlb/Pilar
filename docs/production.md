# Pilar release guide

[Pilar’s public site](https://pilar.nikolamarkovic-idea.workers.dev/) serves the homepage at `/`, shareable samples such as `/?sample=es` and the saved reader at `/?reader=1`. Signed-in readers open their library. [Pilar Plus](billing.md) raises the manual lesson limit from five to ten requests per UTC day for US$3 a month, including applicable tax. Both plans depend on daily availability and allow two active schedules.

## Automatic production releases

[Deploy Pilar](../.github/workflows/deploy.yml) runs on pushes to `main`. A separate job runs type checks, lint and tests, then replays the schema on disposable PostgreSQL 18 with mock Auth tables. It checks an upgrade, a repeat run and rollback of a deliberately failed batch. The production job builds the connected site with Google and Plus enabled, tests it in Chromium and checks Cloudflare bindings before migrating Neon.

The GitHub `production` environment allows only the `main` branch. It holds `CLOUDFLARE_ACCOUNT_ID` and a `CLOUDFLARE_API_TOKEN` with the Individual Workers Editor role for Pilar. The build uses the public `VITE_NEON_AUTH_URL` and `VITE_CONTACT_EMAIL` settings. Only the migration step receives `DATABASE_URL_UNPOOLED` (the direct schema owner connection). Both migrations and speech use the same `NEON_BRANCH_ID` and Auth endpoint. Keep the Worker's pooled connection, Stripe, ElevenLabs and speech credentials in Cloudflare.

Releases run one at a time. The workflow checks the head of `main` before migration, before deploying a changed speech function and before publishing the Worker and site together. The last step compares the live homepage and privacy page with the build and checks the commit SHA in the `X-Pilar-Revision` header on `/api/health`.

### Neon speech releases

ElevenLabs remains the primary narrator. Every release checks the private Neon fallback using a fixed phrase. The check requires anonymous requests to fail and validates the WAV data, word timings and duration at both speeds. It sends no reader data and consumes no ElevenLabs credits.

The [speech release script](../scripts/release-speech.mjs) packages only the files selected by [neon.ts](../neon.ts), including the voice registry and dictionaries. Before migrations, the workflow extracts that ZIP outside the checkout and tests the function offline with a temporary secret. An authenticated response identifies the running bundle by a hash of those files. When the live hash matches the build, the workflow skips the upload. Otherwise it checks the existing function's branch, URL, runtime and secret names, deploys only `speech`, waits for the new deployment to become active and checks both recordings against the expected revision. Cloudflare publication requires these checks to pass.

Store `NEON_PROJECT_ID` and a [project-scoped Neon API key](https://neon.com/docs/manage/api-keys) named `NEON_API_KEY` in the GitHub `production` environment. Only the upload step receives the key. Its scope is the whole Pilar project. Keep `SPEECH_SECRET` in that environment for the authenticated checks, matching the bearer already shared by Neon and Cloudflare. The [deployment request](https://neon.com/docs/reference/api/functions/create-project-branch-function-deployment) inherits the existing Neon secrets. It does not reconfigure Auth or redeploy other functions.

Keep the speech API compatible with the current Worker. If the upload times out, check the active deployment before retrying. A failed check blocks Cloudflare publication. A successful Neon deployment remains active even if a later stage fails. If a broken function cannot pass the initial check, restore the last working speech package on the selected branch and rerun the workflow. Use the full `pnpm deploy:neon` command for provisioning, as it also manages Auth and migrations.

### Adding migrations

Append the next four-digit file in [neon/migrations](../neon/migrations/), for example `0010_lesson_notes.sql`. Keep earlier files intact. Use schema-qualified names and make each change compatible with the running Worker. The [automatic migration policy](../scripts/migration-policy.mjs) parses each pending file before running any SQL from the batch. It accepts new Pilar tables, enums, nonunique indexes, new invoker functions, revoking public access, and additive columns. A new required column needs a non-null literal default. The checks limit accidents and still require normal code review.

The [database release step](../scripts/release-database.mjs) verifies TLS, the Auth endpoint and database name, the actual Neon branch ID and the existing Pilar schema. Under an advisory lock it checks the applied file names and checksums. Pending changes and their history entries commit in one transaction. Lock waits are limited to five seconds and SQL statements to 30 seconds. The runner reads the history again after commit. A failed check stops publication.

For a rename, removal, data rewrite, function replacement or other unsupported change, stage the compatible changes first. Test the more invasive work on an isolated branch, review the recovery plan and apply it separately with the [migration runner](../scripts/migrate.mjs) on the intended database. Keep the reviewed migration file in Git. Never edit the history table to bypass a failed check.

If migration fails, check the ledger before retrying. If Cloudflare fails after commit, the previous Worker can keep using the extended schema. Fix forward, or revert the application code while retaining committed migration files. Use **Run workflow** on the current `main` to retry. A retry verifies and skips recorded files. A Worker rollback does not undo database changes.

## Release checks

Use separate development, staging and production credentials. Test Google sign-in, email verification, password recovery, sign-out and the membership portal with a dedicated test account. Exercise successful purchases and cancellations in a Stripe sandbox before enabling sales. Keep transaction records and release evidence outside the repository.

Check the homepage, samples, signed-in audio and word highlighting on desktop and mobile, including Safari. See the [billing checklist](billing.md#verify-before-launch) for the payment and subscription checks.

## Package without publishing

For [ElevenLabs](backend.md#optional-elevenlabs-narration), set the server-side API key in the deployment environment and run `pnpm production:narration`. This checks the local key's plan and credit availability without generating speech. The optional `--synthesize` flag spends credits on one short sample. The Worker checks the paid plan before each request and falls back to Neon eSpeak NG when the provider is unavailable. Clear `ELEVENLABS_LANGUAGES` in [Wrangler](../wrangler.jsonc) to suspend provider calls without affecting existing recordings. Keep the privacy notice current.

Use Node 24 and pnpm 9.15.9. Install dependencies and browser support with `pnpm install --frozen-lockfile` and `pnpm exec playwright install chromium`. For the connected build, use an ignored `.env.production.local` or equivalent CI settings. Supply the real domain and monitored contact address. Use the selected branch's Auth URL or leave it out when `.env.neon` already provides the endpoint.

```dotenv
VITE_PILAR_ORIGIN=https://pilar.example.org
VITE_CONTACT_EMAIL=support@example.org
VITE_GOOGLE_AUTH=true
VITE_BILLING=true
```

The Vite switches control the browser. Keep Google off until the provider is configured. Keep legacy `VITE_SUPPORT_*` values empty. Set `VITE_BILLING=false` for a free-only launch before any subscriptions exist. With subscribers, keep the membership and portal UI enabled even while pausing new purchases.

```sh
pnpm check:launch
pnpm audit --prod --audit-level high
pnpm build:production
pnpm exec wrangler deploy --dry-run
```

The connected build checks the prerendered HTML and security policy against local browser fixtures. It requires no production Stripe secrets. The email-only pilot uses `pnpm build:beta` and `pnpm deploy:worker`. That deployment disables checkout and hides membership management. Do not use it for a site with active subscribers.

## Release on an isolated deployment first

1. Confirm the account, branch, database, Worker name, hostname and private audio bucket in [cloud setup](backend.md). Verify the previous Worker version and a database restore point. Keep sandbox and live environments separate. Configure a separate Worker and bucket for staging before running any deployment command. The checked-in Wrangler target is the existing Pilar Worker.
2. Complete [Google setup](google.md). Run `pnpm production:auth` with the Neon CLI signed in. Check real email verification, recovery, consent, account switching and sign-out in a clean browser. Confirm the public origin is trusted and development access is disabled.
3. Apply all migrations through [0009](../neon/migrations/0009_plus_allowance.sql) with `pnpm db:migrate` on a provisioned branch, or provision Neon and speech with `pnpm deploy:neon`. Both commands write to the selected environment. Run `pnpm beta:status` to check migration history and operational warnings.
4. Follow the [membership guide](billing.md). Provide server-only values from [.env.billing.example](../.env.billing.example) through the deployment environment or an ignored `.env.billing` file. Keep `BILLING_CHECKOUT=false`. Use the same exact origin as the browser. Run `pnpm production:billing` to check the Stripe product, amount, portal, mode and webhook registration. Verify customer-facing terms, refund handling, support inbox and merchant eligibility.
5. When authorized to publish, run `pnpm deploy:production`. It checks the Auth configuration, schema and speech endpoint, builds the connected frontend, tests the shell and deploys the Worker and assets. It also verifies billing configuration with Stripe whenever purchases are enabled. Runtime secrets are passed in a temporary ignored file that is removed after deployment.
6. Check `/api/health`, onboarding, both audio speeds, word lookup, saved progress and daily delivery on a phone and desktop. On staging, exercise checkout, duplicate prevention, signed events, cancellation, payment failure, refunds and renewal. Confirm the free and paid limits using separate accounts.
7. Repeat the provider checks against live settings with purchases paused. Use the approved Plus product, dedicated portal, live credentials and live webhook secret. Review [sales locations](billing.md#sales-locations) and confirm signed delivery. Once approved, set `BILLING_MANAGED_APPROVED=true` and `BILLING_CHECKOUT=true` and redeploy. Verify the country prompt and hosted offer on the public site. See [billing operations](billing.md#operations-and-account-deletion) for review flags and account removal.

For rollback, first pause checkout, expire open sessions in Stripe and retain portal access. Restore a compatible Worker version and verify the signed endpoint, Auth, library and audio again. Database migrations, charges, subscriptions and stored recordings survive a Worker rollback.

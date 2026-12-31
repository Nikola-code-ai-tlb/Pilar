# Pilar release guide

[Pilar’s public site](https://pilar.nikolamarkovic-idea.workers.dev/) serves the homepage at `/`, shareable samples such as `/?sample=es` and the saved reader at `/?reader=1`. Signed-in readers open their library. [Pilar Plus](billing.md) raises the manual lesson limit from five to ten requests per UTC day for US$3 a month, including applicable tax. Both plans depend on daily availability and allow two active schedules.

## Automatic Cloudflare releases

[Deploy Pilar](../.github/workflows/deploy.yml) runs on pushes to `main`. It checks types, lint, database and Worker tests, builds the connected site with Google and Plus enabled, and tests the production shell in Chromium. Only the current head of `main` can publish. Wrangler deploys the Worker and static assets together. The final step compares the live homepage and privacy page with the build and checks the full commit SHA in the `X-Pilar-Revision` header on `/api/health`.

The GitHub `production` environment allows only the `main` branch. It holds `CLOUDFLARE_ACCOUNT_ID` and a `CLOUDFLARE_API_TOKEN` with the Individual Workers Editor role for Pilar. The build also needs the public `VITE_NEON_AUTH_URL` and `VITE_CONTACT_EMAIL` values. Runtime credentials for Stripe, ElevenLabs, Neon and speech stay in Cloudflare. The workflow checks the binding names before publishing. Keep credentials out of the repository, build output and logs.

Cloudflare releases leave Neon and stored lesson audio in place. Deploy changes to the Neon speech service separately. When migrations change, apply and verify them on the production branch before updating the GitHub environment variable `NEON_MIGRATIONS_TREE` to the result of `git rev-parse HEAD:neon/migrations` for the verified commit. The workflow blocks an unverified migration tree. Use **Run workflow** on `main` to retry a release.

If verification fails after publication, check the active Cloudflare version before retrying. For a code rollback, revert the change on `main` so the checked build and the published revision stay together. A Worker rollback does not undo database changes.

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

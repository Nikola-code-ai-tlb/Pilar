# Pilar email beta

This is the email-only release path. For Google and account-linked payments use the [production guide](production.md). Before deleting any account that has used billing, follow [billing reconciliation](billing.md#operations-and-account-deletion).

Start with five readers. Check that they can verify an email, start a track and return to a second lesson before inviting the next five. Sample links are public and anyone with a verified email can join. Daily delivery means a new lesson appears in Pilar. The only emails in this release are for account access.

## Prepare without publishing

Use Node 24, the pinned pnpm and Playwright Chromium. The launch checks use disposable databases, simulated account and provider responses, and a local browser. The beta build takes its public Auth endpoint from the build environment or the existing `.env.neon` file. Browser verification intercepts requests so no account is created.

```sh
pnpm exec playwright install chromium
pnpm check:launch
pnpm audit --prod --audit-level high
pnpm build:beta
pnpm exec wrangler deploy --dry-run
```

The beta build and `pnpm deploy:worker` keep Google, Stripe and sponsorships off, including when other local builds opt in. The optional-provider suite uses simulated settings for regression testing. Run `pnpm test:beta` for the email-only flows alone. Never paste passwords, verification codes or server secrets into public settings.

Ordinary `pnpm dev` uses the standalone reader. Keep a separate Neon test branch, Worker and private audio bucket for connected development. Use synthetic readers in the test environment. Check that the Auth and database endpoints refer to the same branch, and verify which deployment `.env.connected.local` targets before using `pnpm dev:connected`. Connected mode can change real data. Keep branch-specific credentials and speech secrets separate.

## Before the first invitation

1. Choose a monitored support inbox. Add `VITE_CONTACT_EMAIL` and the public HTTPS `VITE_PILAR_ORIGIN` to the ignored `.env.production.local` file. Check the address on `/privacy`. If the address is empty, the contact section stays hidden. Read the notice and decide who will review reports and removal requests daily.
2. In Neon Auth, enable email/password signup, require verification by code, send a code on signup and revoke sessions on password reset. Leave automatic resends on sign-in off because Pilar handles that case. Keep the built-in sender for this small test. Check both verification and reset messages in a real inbox. Review [Neon’s production checklist](https://neon.com/docs/auth/production-checklist) before increasing volume.
3. Disable social sign-in providers on the beta branch, including any shared Google provider. The hidden button only controls Pilar’s UI. Trust the exact site origin and remove localhost access on production once development is isolated. With the Neon CLI authenticated and linked to the intended branch, run `pnpm beta:auth`. This reads configuration and reports warnings. Confirm the exact trusted origin separately in the console. The check cannot confirm email delivery.
4. Check Cloudflare and Neon quotas, billing alerts and the private bucket. Verify the previous working Worker version and the database restore window. Practice restoring to a separate branch and checking record counts. Keep restored data private and schedules off. The application limits below cap attempts. They cannot guarantee a specific bill.
5. Rehearse the release on an isolated deployment. Review the first few generated readings against the linked articles, including dates, proper names, translations, quiz keys and pronunciation. Generated content can still be wrong even if automated review passes.

## Release with approval

Confirm the connected project, branch, direct database connection, Worker and R2 binding before changing any live service. The release commands below **write to the selected environment**.

1. For an existing provisioned branch with current credentials, use `pnpm db:migrate`. For a new environment follow the [cloud guide](backend.md). Apply all migrations through [0009](../neon/migrations/0009_plus_allowance.sql) even on the email-only beta. The Worker uses the shared reservation function for free lessons. Keep applied migrations untouched.
2. Run `pnpm beta:status`. Resolve missing migrations or schema issues. Check any queued work.
3. Run `pnpm deploy:worker` when ready to publish. This verifies migration history and speech, then builds and tests the email-only client before deployment.
4. Check `GET /api/health` for HTTP 200 and `{"ok":true}`. This checks liveness alone. Open a sample in a clean phone browser, confirm signup and resend, verify the code, create a track, play both recordings and save a word. Reload, sign out, use password recovery, sign back in and verify that another device sees the same library. Confirm a different account gets its own library.
5. Check the scheduled lesson before and after release time, pause and resume the track and confirm that progress persists. Test reporting and data download. Exercise the entire removal and recording cleanup process on a disposable test identity on the isolated branch. Hold invitations if any of these checks fail.

## Daily checks

Run `pnpm beta:status` against the intended branch. It opens a read-only transaction using `DATABASE_URL_UNPOOLED`, checks migration history and returns aggregate counts. Both beta checks return exit code 0 for success, 1 if unavailable and 2 for attention. They run on demand. They send no alerts. Check [pilot participation](pilot.md) after the first week.

| Signal | Action |
| --- | --- |
| `overdue_30m` | Check the last two 15-minute runs and the `delivery_run`, `delivery_failed` and `request_failed` logs. Inspect source availability, AI, speech, Worker and database limits. A run can start four jobs, two at a time. |
| `manual_limit` or `scheduled_limit` | Review `generation_utc` and provider usage. An exhausted daily allowance resets at 00:00 UTC. A zero limit stays paused. |
| `lesson_reports` | Review the linked lesson, source and category in a private operator session. Avoid opening unrelated answers, writing or history. Clear that report after addressing it. |
| `deletion_requests` | Review each pending request promptly. `waiting_24h` counts requests at least a day old. Follow the process below. |
| `audio_waiting_2h` | Check `audio_cleanup_failed`, R2 permissions and the next cron run. Leave the queue entry in place until the recordings are gone. |

Use the following queries privately. They contain identifiers and must stay out of shared logs.

```sql
select user_id, lesson_id, reason, reported_at
from pilar.lesson_reports order by reported_at;

select user_id, requested_at
from pilar.deletion_requests order by requested_at;
```

### Data requests

Readers can download a JSON copy of released learning data from **Profile & settings → Manage my data**. This excludes audio binaries, private account credentials and unreleased lessons. Readers can also type DELETE and send a removal request. A pending request leaves the account operational and can be canceled.

Verify the requester and the exact account UUID before processing. Recheck that the same request is still pending immediately before removing the identity through Neon Auth. Stop on cancellation or any mismatch. Never rely on an email address alone. Never delete based on a report about a lesson. Account removal is irreversible.

Postgres cascades to tracks, lessons, saved words, writing, scores, reports, usage and requests. A separate queue retains the former account ID for private audio removal. The first attempt waits an hour for generation to finish. Each cron tick can process one prefix page of up to 500 keys and retries incomplete work after 30 minutes. Verify both the absence of the request and the empty UUID prefix in the intended bucket. Provider backups may retain earlier data according to configured retention. Preserve pending removals and reconcile them if a backup is ever restored.

### Limits and incidents

The beta allows two active schedules per account and five manual starts or swaps per account per UTC day. Two manual requests can start in a rolling 15 seconds. Shared defaults allow 100 manual and 60 scheduled attempts per UTC day. The manual counter carries over known usage on migration day. The scheduled counter starts at zero because older versions did not record it. Failed generation consumes an attempt. Model retries, speech and storage costs vary.

To pause new generation during an incident, save the current values and then run the update on the affected branch only. Work already in progress may finish. Reading existing material and the recording cleanup job continue.

```sql
select kind, daily_limit from pilar.generation_budget;
update pilar.generation_budget set daily_limit = 0
where kind in ('manual', 'scheduled');
```

Restore the saved limits by kind when resolved. A limit applies to the entire UTC day, including attempts already used. Avoid resetting counters. Pause invitations if access fails, delivery falls behind, content is unreliable or projected expenses exceed budget.

For a bad release, restore the previous working Worker version and repeat the browser checks. A rollback leaves database changes and audio in place. Older Workers may lack the verified-account check and cleanup loop. Keep signup closed if access checks are in doubt and monitor pending removals until the fix ships. If data needs recovery, restore to a separate branch first and reconcile post-restore writes and removals before any cutover.

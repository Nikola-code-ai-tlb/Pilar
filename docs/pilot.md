# Pilar’s first 10 readers

Use the [public site](https://pilar.nikolamarkovic-idea.workers.dev/) for Google sign-in and [Pilar Plus](billing.md). The [email-only beta checklist](beta.md) is for a separate deployment without billing.

**Start with free lessons and personal invitations.** The first question is whether people choose to read a second article on another day. They can try a sample without an account.

## A two-week pilot

1. Invite five people who already want to learn a language. In Pilar, choose **Invite** and select a sample in Spanish, French, German, Italian or Russian. Send each person a link in the language they want to try. A sample link contains only a language code, such as `/?sample=es`. It gives no special account access. People can forward it. Signed-in users keep their own library.
2. Ask each person to play a passage, tap a word and finish the quiz. Watch one person try it without coaching. After the first reading, ask what they would want to read tomorrow. **Join free** opens account setup with Google or email on the public site. Guest work stays in the browser.
3. Invite five more after verifying the first group can sign in, receive a second lesson and pause. Encourage different reading times. The current scheduler starts up to four tracks every 15 minutes, so several people choosing the same time can see delays. Lessons appear inside Pilar. There are no daily emails.
4. After each group has a full week of follow-up, review aggregate results and ask anyone who stopped what got in the way. A useful first target is six out of ten creating a track, four finishing Day 1 and three returning for another day. These are suggested goals for a small pilot. They are not forecasts. Fix delivery or onboarding problems before expanding.

**Suggested invitation**

> I’m trying out Pilar, a short daily language reader. Would you try this lesson with me? You can listen, tap a word for its meaning and take a three-question quiz without an account. I’d love to know what made you want to read another one, or where you got stuck. [sample link]

## What to measure

Run [pilot.sql](../scripts/pilot.sql) privately in the SQL editor for the intended Neon branch. It reads aggregate counts from existing application records. No guest identifiers, tracking pixels or new analytics events are collected. Keep a simple count of invitations yourself. Because links are public, the report cannot attribute a signup to a particular invitation.

| Question | How to read the report |
| --- | --- |
| Are people starting? | `new_learners_7d` counts people creating their first track in the last seven days. Signing up alone does not count. |
| Do they finish? | Divide `cohort_completed_first` by `cohort_learners` for learners who started 7–14 days ago. |
| Do they return? | Divide `cohort_returned` by `cohort_completed_first`. They finished another day on that first track on a later UTC date during the first week. A one-day track cannot qualify. |
| Is the service keeping up? | Compare `active_learners_7d`, `completed_editions_7d`, `audio_pairs_released_7d` and `overdue_tracks`. Investigate persistent overdue work and rising generation with flat practice. |

Use counts with small groups. Skip ratios with a zero denominator. Retakes replace saved completion times, and swaps inherit release dates. The report measures retained progress. Read actual costs from provider bills.

## Plans and costs

Free accounts can request five lessons manually per UTC day. [Pilar Plus](billing.md) allows ten total for US$3 a month, including applicable tax. Both plans allow two active schedules and depend on shared daily capacity. Review monthly Cloudflare, Neon, speech, email and domain costs alongside actual subscription proceeds after fees and refunds.

Use **Profile & settings → Membership & billing** for account-linked checkout and cancellation. Earlier pilot Payment Links cannot grant Plus. Keep legacy `VITE_SUPPORT_*` settings empty in production. Reconcile any earlier subscriptions in Stripe and preserve their cancellation path.

## Deployment checklist

- Set public options in an ignored `.env.production.local` or the build environment using [.env.example](../.env.example). Production requires a monitored public `VITE_CONTACT_EMAIL` for feedback and data requests and the exact HTTPS site origin in `VITE_PILAR_ORIGIN`. Never put secrets in `VITE_*`.
- Follow the [cloud setup](backend.md). Confirm the intended Neon branch, Cloudflare account and private R2 bucket. Use a separate development branch first. Check [Neon Auth production settings](https://neon.com/docs/auth/production-checklist), including trusted origins, verification codes, SMTP delivery and removal of development access from production. Check data downloads and the deletion queue, including removal of private recordings. Review publisher permissions and attributions before enabling commercial placements. Spot-check AI adaptations against the source.
- Run `pnpm check:launch` with Node 24, the pinned pnpm and Playwright Chromium. This checks types, lint, isolated database and Worker tests, guest and simulated connected browsers, the built shell with its [static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/) and a [Wrangler dry run](https://developers.cloudflare.com/workers/wrangler/commands/workers/). Run `pnpm audit --prod --audit-level high` as a separate dependency check.
- Before publishing, record the last good Worker version and verify a database restore point. Apply all migrations through [0009](../neon/migrations/0009_plus_allowance.sql) with `pnpm deploy:neon` for full provisioning or `pnpm db:migrate` on an existing verified branch. Follow the [production guide](production.md) for Google and Plus. Reserve `pnpm deploy:worker` for the isolated email-only beta.
- After publication check `GET /api/health` for HTTP 200 and `{"ok":true}`. It checks only Worker liveness. In a clean browser confirm sample audio, invitation, email verification, a personalized lesson, saved progress after reload, pause and resume. Verify a scheduled release before widening access. Confirm the public client has the intended funding settings.
- Review Worker errors and provider usage daily during the pilot. Set a spending alert for your actual budget. Service-wide attempts are capped. Signups, token use, storage and provider costs still need monitoring. Estimates of audio volume are in [Daily cycle and limits](backend.md#daily-cycle-and-limits).
- Hold further invitations if verification fails, overdue work persists across two cron runs or expenses exceed the pilot budget. For a bad release, restore the prior working [Cloudflare Worker version](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) and repeat the smoke checks. Leave the additive migrations in place. Older Workers may lack the new checks and cleanup task. Review the rollback steps in the [beta guide](beta.md). A Worker rollback does not undo database changes, R2 writes or Stripe subscriptions.

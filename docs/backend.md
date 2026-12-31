# Pilar cloud setup

The guest reader runs without credentials. Connected accounts use Neon Postgres, managed Better Auth and a [Neon Function](https://neon.com/docs/compute/functions/overview) for speech. One Cloudflare Worker serves the built frontend, checks access, calls Workers AI, stores audio in private R2 and schedules lessons. Running `pnpm build` alone makes no cloud changes.

Follow the [production release guide](production.md) for Google sign-in and Stripe memberships. The [email-only beta](beta.md) uses a separate deployment command that disables Google, billing and sponsorships in the browser. Configure Neon’s sign-in methods separately.

## Neon

1. Use Node 24 and run `pnpm install --frozen-lockfile`. Sign in with `pnpm exec neon login`. On this checkout, verify the linked branch with `pnpm exec neon status --current-branch`. On a fresh checkout, use `pnpm exec neon link --project-id <project-id> --branch <branch-id> --no-env-pull` to link the existing project. The local `.neon` context is ignored.
2. Use a dedicated project in a [Functions region](https://neon.com/docs/compute/functions/overview), such as AWS US East 2. Test changes on a development branch first. Check the selected branch before each deployment. Managed Auth needs an eligible AWS project. Preserve existing access restrictions.
3. Run `pnpm deploy:neon`. This applies [neon.ts](../neon.ts), deploys the authenticated speech endpoint and pulls branch settings into `.env.neon`. The first run generates a random speech secret in `.env.speech`. Keep both files private. Reuse the same speech secret when deploying the Worker. Changing it requires redeploying both services.
4. The command also runs `pnpm db:migrate`. The [migration runner](../scripts/migrate.mjs) uses `DATABASE_URL_UNPOOLED` for a transaction, an advisory lock and checksums in `pilar_migrations.applied`. On an existing branch, only new migrations run. Keep applied files intact. The [initial schema](../neon/migrations/0001_pilar.sql) requires permission to reference `neon_auth."user"(id)`. The application tables and routines live in the private `pilar` schema.
5. Enable email/password login and signup. Require [email verification by code](https://neon.com/docs/auth/guides/email-verification) and enable [session revocation on password reset](https://neon.com/docs/auth/guides/password-reset). Send codes on signup. Pilar handles resend and unverified sign-in. The Worker checks verification on every private request, including older sessions. **Forgot password?** uses a separate [reset code](https://neon.com/docs/auth/guides/plugins/email-otp). Check the [production settings](https://neon.com/docs/auth/production-checklist). Keep localhost disabled on the production branch.

The [speech bundle](../neon.ts) stages the pinned [eSpeak NG Emscripten build](https://github.com/echogarden-project/espeak-ng-emscripten), license and 18 dictionaries. The function authenticates the Worker using `SPEECH_SECRET` before starting synthesis. The browser never receives this secret.

The initial live deployment used `PILAR_COMPACT_SPEECH=1` to fit the MCP upload limit. In this mode the function loads public voice data from jsDelivr or unpkg once per cold start and [verifies its SHA-256 checksum](../speech/preload.mjs). Neither service receives lesson content. The default CLI bundle carries voice data in the archive and works independently of those CDNs.

## Cloudflare

1. Sign in with `pnpm exec wrangler login` and verify the account with `pnpm exec wrangler whoami`. The account needs Workers AI and R2 enabled. Review [R2 pricing](https://developers.cloudflare.com/r2/pricing/) before enabling it. Once per account, create the private Standard bucket using `pnpm exec wrangler r2 bucket create pilar-audio` or select an existing private bucket in [wrangler.jsonc](../wrangler.jsonc).
2. Follow the [production release guide](production.md) for `pnpm deploy:production`. The email-only pilot uses `pnpm deploy:worker`. Both commands check the selected branch and migration history, test a short authenticated speech request, build the client with its public Neon Auth URL and publish the Worker and assets. Wrangler receives a temporary, ignored JSON file with the Worker settings. The script removes that file after Wrangler exits.
3. Register the exact HTTPS origin returned by Wrangler with `pnpm exec neon neon-auth domain add https://<worker-host>`. Add a custom domain separately if needed. See [trusted origins](https://neon.com/docs/auth/guides/configure-domains). Verify sign-in, creation of one track, both audio speeds, and a reload after saving a word.

| Setting | Scope and source |
| --- | --- |
| `VITE_NEON_AUTH_URL` | Public browser build setting, from `NEON_AUTH_BASE_URL` |
| `VITE_GOOGLE_AUTH` | Optional public flag. Set to `true` to show Google sign-in on connected builds. |
| `VITE_BILLING` | Public membership UI switch. See [server-side settings](billing.md) for verified billing. |
| `NEON_AUTH_URL` | Worker, the same branch's `NEON_AUTH_BASE_URL` |
| `DATABASE_URL` | Worker, pooled Neon Postgres connection for the application schema owner |
| `SPEECH_URL` | Worker, HTTPS URL of the branch’s `speech` function |
| `SPEECH_SECRET` | Worker and speech function, shared random bearer secret |

## Maintaining languages

Update [the language registry](../src/languages.ts) for availability, varieties, teaching guidance and voice changes. Keep language codes and variety IDs stable because they are stored on tracks. The first listed variety is the default for older tracks. The shared validator accepts live and beta choices, labels beta in the picker and rejects coming-soon choices. Only mark a language as a guest sample once its text, glossary, recordings and timing data are bundled.

The Neon build extracts the eSpeak voice list from the registry. Keep the base eSpeak dictionary identifier in each profile and use variety overrides for regional voices. Test local synthesis and the packaged speech function whenever identifiers change. The client and Worker also import this file, so keep all credentials in server secrets.

[Migration 0007](../neon/migrations/0007_language_profiles.sql) adds nullable track varieties and optional saved-word readings. The lesson Markdown reader accepts both the original six glossary columns and a seventh column for pronunciation. Existing lessons and audio require no regeneration.

## Optional ElevenLabs narration

Pilar supports [ElevenLabs](../worker/elevenlabs.ts) for all 18 languages in connected lessons. `ELEVENLABS_VOICE_MODE=premade` selects Alicia, the multilingual replacement for [Alice](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices). The model receives the target language code. It may not reproduce every regional accent.

Before each request, the Worker checks the [subscription](https://elevenlabs.io/docs/api-reference/user/subscription/get) for an active paid tier and available credits. Free, exhausted and unverifiable plans use Neon without sending the reading to ElevenLabs. The credit check is an estimate, so leave paid overages off at the provider. The [timed speech API](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps) receives the adapted reading, language, model and voice ID as described in the [privacy notice](../src/routes/privacy.tsx). Check [commercial usage rights](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform) before changing plans or reusing stored recordings.

1. Check the selected [voices](../src/languages.ts), API workspace access, [pricing](https://elevenlabs.io/pricing/api), logging and retention. Test the actual voice IDs with nonpersonal sample text. `ELEVENLABS_VOICE_MODE` chooses premade or regional voices.
2. Use a restricted key with Text to Speech access and User Read for the subscription check. Set a credit limit. For an existing Worker, store it with `pnpm exec wrangler secret put ELEVENLABS_API_KEY` using the interactive prompt. [This publishes a new Worker version immediately](https://developers.cloudflare.com/workers/configuration/secrets/). Never put the key in a browser variable, source file or command argument.
3. Set `vars.ELEVENLABS_LANGUAGES` in [wrangler.jsonc](../wrangler.jsonc) to the language codes to enable, for example `sr` for Serbian or `ru,es,sr` for three languages. This applies to all new connected readings in those languages, including swaps and scheduled lessons. Regenerate the bindings with `pnpm exec wrangler types --include-runtime=false worker/bindings.d.ts` and use the normal Worker release process. The deploy script preserves existing optional secrets.
4. Verify a new reading. One successful v4 request gives a single private 24 kHz WAV. Both tracks refer to the same native URL and word timings. Slow playback uses 0.75× with pitch preservation. The `elevenlabs_fallback` event distinguishes a plan check failure (`plan`) from a rendering or alignment issue (`audio`). A failed alignment can still consume credits. Pilar makes at most one synthesis request and uses Neon for passages over 1,700 characters.

To switch back, clear the language list and redeploy. Previously published audio and bundled samples stay as they were. Local guest generation continues to use eSpeak NG.

### Public samples

The homepage and the five language previews use prerecorded clips. Replaying them consumes no API credits. The Spanish, French, German and Italian clips are in the starter manifest. Russian uses day 14 of the demo course. Existing guest lessons with identical text pick up the new audio and timings without changing their IDs or progress.

Run `node --experimental-transform-types scripts/narrate-samples.mjs` to check the public texts and word counts offline. For an intentional refresh on an active commercial account, use `node --env-file=.env --experimental-transform-types scripts/narrate-samples.mjs --render-commercial`. This spends credits for any missing clips in the local cache. Check the results before applying with `node --experimental-transform-types scripts/narrate-samples.mjs --apply`. Keep the old assets for earlier browser sessions. The utility checks the approved five passages before any provider call.

## Connected development

Create an ignored `.env.connected.local` with matching public endpoints for a development branch and Worker. Production Neon Auth intentionally blocks localhost.

```dotenv
VITE_NEON_AUTH_URL=https://<branch-auth-host>/neondb/auth
PILAR_DEV_API_ORIGIN=https://<worker-host>
VITE_GOOGLE_AUTH=true
```

Run `pnpm dev:connected` and open the localhost URL printed by Vite. The Neon branch must allow localhost. This mode proxies library requests to the specified Worker. **Signing up creates a real account, and edits affect that deployment.** This command does not deploy code, migrate the database or change Neon settings. The file is ignored by ordinary development and production builds.

To run the Worker locally too, use a test branch, copy [.env.example](../.env.example) to `.env.local` and [.dev.vars.example](../.dev.vars.example) to `.dev.vars`. Set the required values in the table. Vite proxies `/api` to the Worker on port 8787. Run `pnpm build`, `pnpm exec wrangler dev` and `pnpm dev` with the two servers in separate terminals. Configured Neon writes and Workers AI calls can use real services. Leave the frontend Auth URL empty for a guest-only build.

### Google sign-in

Follow [Google sign-in setup](google.md) to configure a Google web client, check the linked branch and verify a production return. Set `VITE_GOOGLE_AUTH=false` on email-only development branches. The beta packaging path always hides Google.

Run `pnpm test:beta` for email-only tests, `pnpm test:pilot` for Google and legacy options, and `pnpm test:membership` for Plus. These tests use simulated responses. Always use a real inbox to verify a release.

## Sources and swaps

Each account request carries a short-lived [Neon Auth JWT](https://neon.com/docs/auth/guides/plugins/jwt). The Worker validates the signature against the configured branch’s public keys, checks the issuer, audience and expiration, confirms that the account still exists, is verified and is not banned, then scopes every account query to the verified user ID. Audio retrieval also checks lesson ownership and release time. The browser has no database role or direct bucket access.

| Request | Behavior |
| --- | --- |
| `GET /api/health` | Anonymous liveness check. Returns only `{"ok":true}` without touching the database or upstream services. |
| `GET /api/billing` | Returns verified membership status and available actions. Live checkout includes `billingCountry` when eligible or `unavailableMarket` when blocked by location. |
| `POST /api/billing/checkout` | Send the confirmed country code, for example `{"billingCountry":"CA"}` in live mode, or `{}` in the sandbox. Returns the hosted Checkout URL. |
| `POST /api/billing/portal` | Send `{}` to open the signed-in customer’s Stripe portal. |
| `POST /api/billing/webhook` | Receives [signed Stripe events](billing.md#operations-and-account-deletion). The Worker checks Stripe’s signature on the raw request body. No reader session is required. |
| `POST /api/delivery` | Takes `track_id` and a boolean `paused`. Returns the updated `track`. Pausing cancels unreleased work. Resuming skips missed days and uses the next future local slot after the latest released lesson date. |
| `POST /api/tracks` | Accepts a track with optional `source_preferences` and `topic_tags`. The first lesson can also take a source override. |
| `POST /api/preferences` | Replaces one track's settings with `track_id`, a map of connector IDs to `active`, `prioritized` or `hidden` in `source_preferences`, and an array of `topic_tags`. Unset sources are active. |
| `POST /api/swap` | Pass the current released `lesson_id` to request another source. Optionally include `connector_id`, `custom.url` or `custom.text`. A custom request applies only to this lesson. |
| `GET /api/state` | Returns all released editions. Count only lessons where `superseded` is false or absent when drawing the column. Use the original lesson UUID when opening a saved word or quiz result. |
| `GET /api/account/deletion` | Checks whether the current account has a pending removal request. |
| `POST /api/account/deletion` | Accepts only `{"confirmation":"DELETE"}`. Returns 202 for a request awaiting manual review. |
| `DELETE /api/account/deletion` | Cancels the signed-in reader’s request. |
| `POST /api/reports` | Stores one category per released lesson for this reader using `lesson_id` and `reason`. A new report updates the category. |

The [catalog](../src/model.ts) defines connector IDs and supported topics. Keep the SQL preference checks and `automatic_sources` function in sync when adding a connector. Hiding a connector preserves released lessons. A change that excludes the source of a precomputed, unreleased edition removes that edition and requeues its original delivery. If all sources matching the selected topics are hidden, generation pauses. Restoring a source or broadening the filters allows the next cron run to pick up due work.

A swap keeps the day, release time and existing results. Deliberately selecting a different active connector can override topic filters for one lesson. PostgreSQL checks the current edition and latest source preferences again before publication. A conflicting swap returns HTTP 409 so the client can refresh.

The custom extractor reads public pages or text. In cloud mode the selected excerpt goes to Workers AI. Only the lesson, attribution, translations and timings are persisted in Postgres. A pasted snippet has no external link. Adding more spoken languages increases the number of annotation requests. Every replacement adds a pair of recordings to R2 so saved editions can still play.

## Lesson images

The Worker uses `ASSETS` for the bundled style reference, `IMAGES` for resizing and dimension checks, `AI` for subject selection, illustration and visual review, and `AUDIO` for private storage. Pilar saves one image of up to 2 MiB per illustrated edition at `<user>/<lesson>/cover-v2`. The same cleanup handles recordings and covers when unpublished work is discarded or an account is deleted. The signed-in browser requests `GET /api/artwork/<lesson>?v=2-<kind>` with its bearer token. The Worker checks ownership and release time before reading R2. It refuses legacy publisher photos. Keep `blob:` in the image policy for local object URLs.

Review publisher image permissions and attribution for commercial use. Follow [the selection rules](illustrations.md) when adding an image CDN. Preserve `global_fetch_strictly_public` in Wrangler. Budget for [image transformations](https://developers.cloudflare.com/images/pricing/), a Gemma subject selection step and an optional passage-only reread, then a Gemma inspection for each valid FLUX.2 Klein 4B drawing. The foreground pipeline has a 32-second model deadline and permits at most two renders. Each accepted object has `review=approved-v1` and a `render` number in R2 metadata.

Publishing a lesson without artwork adds it to `pilar.archive_artwork` in the same transaction. Automatic jobs store no publisher image URL. The 15-minute schedule makes up to three more attempts per lesson after release, one render per attempt. Monitor [Workers AI capacity](https://developers.cloudflare.com/workers-ai/platform/pricing/) and the `illustration_rejected`, `illustration_review_unavailable` and `illustration_unavailable` events. Logs omit lesson text and image URLs. Exhausted jobs remain in the queue with three attempts and the reader keeps its local fallback.

On staging, test a story with a relevant public lead image, then a plain text snippet. Check the image type on each lesson using the `data-art` attribute, which should show `reference` or `subject` respectively. Reopen both readings from History. Check that an unrelated account cannot retrieve the files. Run `pnpm test:worker` and `pnpm test -- illustrations.spec.ts` for the offline checks.

## Daily cycle and limits

A confirmed track starts with a synchronous Day 1. The Worker validates language codes and computes the classical order. It generates the lesson, uploads the audio, then commits the track and edition together. A [15-minute Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/) checks the next delivery in UTC. The interval leaves room for idle Neon databases to [scale to zero](https://neon.com/docs/introduction/scale-to-zero) between checks. PostgreSQL adds calendar days in the learner's timezone and converts each local delivery to UTC, including daylight saving changes. A lease claims one track due within 20 minutes. After a failed attempt, a 30-minute lease gives other due work a turn. Publication checks that the same lease is still valid. The release timestamp prevents readers from seeing precomputed lessons early. Delivery means availability in Pilar. No notification email is sent.

Apply all [migrations](../neon/migrations/) in sequence before deploying the Worker. New tracks allow one to three known languages. Each verified account can start or swap up to five lessons per UTC day. Active [Pilar Plus](billing.md) accounts can request ten in total. The first five reservations do not depend on Stripe. The Worker verifies the current paid period for each extra reservation. Generation failures still consume a reservation.

Both plans allow two manual requests in a rolling 15 seconds. The service reserves separate daily capacity for manual requests (100) and scheduled lessons (60). Exhaustion returns HTTP 429. Creating or resuming a third active multi-day track returns HTTP 409. A paused track or a track with its last lesson released frees a slot. Existing tracks keep their schedules. Run the read-only [pilot report](../scripts/pilot.sql) to review participation and overdue work.

The generator reviews up to 14 results, rotates through up to 50 unmastered saved words and checks the 30 most recent editions for repeats. It uses publisher feeds, public articles, literary excerpts and one-off custom material. The connector supplies the article title, source and URL. [Workers AI Gemma](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/) adapts the material and generates exercises, per-occurrence glosses and sentence translations. The parser reads Markdown sections and retries incomplete rows. The 80/20 balance and grammar review are targets. Unrelated review terms can appear in grammar notes to preserve the article's facts. Incomplete glosses or invalid question counts block publication. A source outage can delay a lesson. Drafts from published sources and URLs also get a second model review against the source and quiz choices before annotation. The reviewer receives no answer key. Pasted material skips this additional request. Each lesson permits at most two drafts. When a passage passes review and its quiz fails, the second attempt can rewrite the questions using the adapted text alone. For A0 and A1, a reviewed passage with an unusable quiz can instead get two sentence gaps and a contextual word question derived from its annotations. Missing source support blocks this fallback. Review can still miss errors or reject a valid draft.

Quiz scores affect the target level, length and sentence complexity. For grammar practice, the Worker checks the third answer against the original edition's answer key. It passes the most recent missed grammar question and its explanation to the generator so the next reading can teach and test the same skill with a different example. If no such question is available, it uses a missed concept label. The review excludes the learner's writing. The generator also receives up to five unmastered words from this track and can review them in the vocabulary note when the article cannot support them.

The eSpeak service renders mono WAVs at 120 and 160 words per minute. It reports word onset events for each recording. The Worker interpolates missing boundaries such as compound forms. The ElevenLabs path uses original character timestamps and the reader's token boundaries.

Each cron invocation starts at most four tracks, two concurrently. It stops launching new jobs after eight minutes. Unverified and banned accounts cannot reserve scheduled capacity. Several learners on the same schedule can queue. [Workers CPU and request limits](https://developers.cloudflare.com/workers/platform/limits/), [AI quotas](https://developers.cloudflare.com/workers-ai/platform/pricing/), [Neon allowances](https://neon.com/docs/introduction/plans) and [R2 allowances](https://developers.cloudflare.com/r2/pricing/) apply at different account and project levels. A minute of native speech plus its slow edition uses roughly 6 MB of uncompressed audio. A 60-day track at this length is roughly 370 MB. Monitor storage, egress, generation and request usage. Free R2 egress does not cover unlimited storage or requests. R2 keys start with the account UUID and lesson UUID. When the Neon Auth identity is deleted, Postgres queues removal of private audio. Follow the [beta guide](beta.md) to confirm cleanup.

## Checks

- `pnpm typecheck` includes the Worker and Neon configuration.
- `pnpm test:db` runs the migration, transactional SQL and Neon HTTP driver against disposable PGlite databases with isolated test identities. It also checks deployment settings.
- `pnpm test:worker` covers signed JWTs, publication, conflicts, simulated upstream services, real speech synthesis and a local R2 binding. Set `PILAR_LIVE=1` to include live source downloads.
- `pnpm exec wrangler types --include-runtime=false worker/bindings.d.ts` regenerates binding types.
- `pnpm build` followed by `pnpm exec wrangler deploy --dry-run` checks Worker packaging without publishing.

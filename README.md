# Pilar

Pilar is a daily language reader built with React 19, TanStack Start, Vite and Tailwind CSS v4. Each reading is a drum in a Greek column. Select a drum to reopen the article, hear the recording and revisit saved words and responses.

## Inviting readers

The homepage offers an audio preview and free samples in five languages. **Invite** shares a public sample. Try [Spanish](http://127.0.0.1:5173/?sample=es) locally. Signed-in readers go directly to their library and can pause or resume a track under **Track details**.

[Open Pilar](https://pilar.nikolamarkovic-idea.workers.dev/) and join free with Google or email. Free accounts get up to five manual lesson requests per UTC day. [Pilar Plus](docs/billing.md) raises the limit to ten total for US$3 a month, including applicable tax. Starting a track, swapping a reading or requesting an extra lesson consumes one request, even if generation fails. At the Free limit, eligible readers can open Plus without starting a payment. Both plans depend on daily availability. Manage or cancel a subscription in **Profile & settings → Membership & billing**.

## Run locally

Use Node 24 and pnpm 9.15.9. The sample needs no credentials. Keep real keys in ignored local files or your deployment secret store. Browser variables prefixed with `VITE_` are public. See the [browser template](.env.example), [Worker template](.dev.vars.example) and [billing template](.env.billing.example).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [Pilar](http://127.0.0.1:5173). **Open reader** goes to [your library](http://127.0.0.1:5173/?reader=1). A new library opens on Drum 14 of a 60-day Russian A2 track. The first 13 results and the initial dictionary are examples. Your changes persist in this browser. Offline readings include four extra Russian lessons from ScienceDaily, BBC News, BBC Sport and Project Gutenberg. New local tracks can open a first sample with English explanations in Russian, Spanish, German, French or Italian. Daily scheduling requires a connected account.

- Select any word to pause the recording, see its meaning and sentence translation and save it. Plum underlines mark saved words from this lesson or unmastered words from earlier ones.
- Drag the waveform or use its arrow keys. Choose the slow recording, the normal recording or 1.25× playback of the normal recording. Skip between sentences and loop a single sentence. Toggle phonetics or use the translation button beside **Aa**.
- Open **Keystone notes** for two language comparisons and words saved in this lesson. Under **Practice**, answer all three questions, repeat the sentence and write a short response. Completing the lesson saves your score, writing and shadowing self-report. Optional AI feedback uses your answers to explain the reading score out of three. A written response earns up to two points each for task, clarity and grammar, along with a suggested revision. You can skip writing. Signed-in learners can turn off review before submitting. Each account has 20 reviews per UTC day. A local review requires Ollama and explicit opt-in. Pilar does not record the microphone.
- Open **Dictionary** for cloze recall and mark a word new, learning or mastered. Use the column with a pointer or arrow keys and Enter. On phones, open it from the drum number or menu.
- Select the language in the header and choose **New track** for onboarding. The profile menu opens theme and account settings.

## Reading sources

On the daily lesson, choose a card to read from that publisher or choose **Swap source** to let Pilar select a different article. Earlier versions remain in History. Choose **Extra lesson** to keep the current reading in place and save a separate lesson in History.

**Paste article** accepts one public HTTP or HTTPS link up to 4,096 characters, or a passage of 20–50,000 characters. Start with the details you want to learn from. Pilar adapts an opening excerpt for one lesson and saves the result with your other readings. Leave private details out of the link and the text. For a specific story, supply its link or paste the story itself. In **New track**, the separate goal field describes a reading skill in up to 500 characters. You can include a target level such as B1.

Use the thumbs on the card or lesson header to prioritize or hide a source for this track. **Undo** restores the previous preference. **Show hidden sources** lets you restore a publisher later. Open **Topics** to restrict automatic selection to matching sections and bring relevant publishers to the front. The 13 built-in sources include BBC Sport and ESPN for football, basketball, tennis and Formula 1, plus Sky News, Al Jazeera, CNBC and NASA. Select **Europe**, **US News**, **Business** or **Politics** for a narrower news feed. The politics sections focus on the UK. Without a filter, the learning path increases the weight of matching sources. Prioritized publishers receive five times their usual sampling weight. Custom text and links are always manual. A thumbs up on the custom card moves it ahead of other cards outside your selected topics.

For a guest, Pilar first looks for an unused matching sample. To generate fresh lessons, run Ollama with the `gemma4:e4b` model on the local machine and open the Vite server on loopback. The pinned eSpeak NG package provides local speech after `pnpm install`. The local server fetches public sources and passes excerpts to Ollama. It generates aligned speech when you open a new lesson. If local speech is unavailable, playback depends on your browser’s installed voices. A fresh lesson can take several minutes. The static frontend alone supports the bundled content.

## Accounts and connected operation

See the [production release guide](docs/production.md) and [Google setup](docs/google.md). Run `pnpm build:production` to build and check the connected client without publishing. The separate [email-only beta](docs/beta.md) keeps Google, payments and ads switched off. Its operations guide covers limits and data requests.

Choose **Sign in** or **Join free** on the sample or open **Profile & settings**. Use **Forgot password?** to get a code by email, then choose a new password. Sign out from your profile to return to the guest library.

To test the connected interface locally, use a development Neon Auth branch and matching Worker in `.env.connected.local` as described in [Connected development](docs/backend.md#connected-development). Run `pnpm dev:connected`. Changes persist on that deployment. Production Auth intentionally blocks localhost. Regular `pnpm dev` runs the standalone sample by default.

Follow [Neon and Cloudflare setup](docs/backend.md) to deploy Neon Postgres, managed Better Auth and the speech function, plus Cloudflare Workers AI and private R2 audio storage. The Worker serves the static TanStack Start shell and handles the API, generation and scheduling. In development Vite proxies `/api` to port 8787. The sample and authenticated libraries are separate. Guest progress stays on the device.

The connected generator supports 18 target languages and 19 topic paths. It sends the excerpt and learning profile to Workers AI and parses delimited Markdown sections. [ElevenLabs narration](docs/backend.md#optional-elevenlabs-narration) uses a single timed recording for all playback speeds when the workspace has an active commercial plan and enough credits. Neon eSpeak NG provides fallback audio. The estimated 80/20 difficulty split is a curriculum target. Both plans allow two active schedules per account. Shared daily limits protect scheduled lessons. Readers can flag a lesson, export their learning data or request account deletion. Provider quotas still apply.

## Site and article languages

Choose the globe in the header or **Profile & settings → Site language**. The main interface supports English, Spanish, French, German, Italian, Russian and Serbian. Administrative screens, some notices and provider messages remain in English. This device setting is independent of the target language and the languages used to explain a lesson.

Choose up to three known languages on a connected track. Open **Translation** beside **Aa** to switch the article language or choose **Compare all**. Word lookups share this selection. Connected readers can also use **Add a translation → Translate lesson** to save additional comparisons on that edition. It uses the existing recording and word boundaries, including on archived lessons. Each account can request up to 20 additional translations per UTC day, independently of the lesson allowance. The Russian demo includes Spanish and Serbian comparisons. Other public previews offer a second translation. Older material may only have the original title or one translation.

### Reviewing an older lesson

Reopen an edition in **History** to see its current cover and word illustrations. If an additional language has a missing sentence or one that repeats the source, choose it in **Article translation** and use **Repair translation**. Pilar keeps the previous word positions and reuses complete glosses. Repairs count toward the translation allowance. Existing scores stay attached to the original answers even when practice shows the choices in a different order.

## Optional sponsorships

The [sponsored reading pilot](docs/sponsored-readings.md) includes a price experiment, example pitch, prospect list, disclosure guidance and setup. The optional reading follows completed practice. It does not consume a lesson request. Leave sponsor settings blank without an approved placement.

## Language profiles

[The registry](src/languages.ts) defines the 18 target languages. Each profile supplies its native name, availability, writing system, reading aids, grammar example, teaching instructions and voices. All 18 are live in connected builds. The guest library includes Russian, Spanish, German, French and Italian.

In **New track**, choose **Language variety** for Spanish, German, French, English, Serbian, Arabic or Portuguese. The saved variety guides vocabulary, grammar and pronunciation in new lessons, including scheduled readings. Tracks without a saved variety use the first one listed. Some varieties share a narrator. For example, local Mexican and Argentine Spanish both use the Latin American eSpeak voice.

The **Notes** tab shows a worked grammar example. Select a word for its contextual explanation. Reading controls appear above the passage when supported. Serbian offers Cyrillic and Latin. Chinese offers Simplified and Traditional via a locally served [OpenCC](https://github.com/nk2028/opencc-js) dictionary. Pinyin, furigana, Russian and Ukrainian stress marks, and Arabic vowel marks appear when the lesson contains suitable annotations. Reading preferences are saved per language on this device. Changing the display preserves the original text, saved words and recording.

Chinese and Japanese generation uses word segmentation for unspaced text. Dictionary lookups, review prompts and speech timing use the same word boundaries. Older lessons retain their existing boundaries and remain readable without annotations.

Follow [backend setup](docs/backend.md) to provision a new environment. For the existing production site, pushes to `main` [test the build, migrate Neon and deploy to Cloudflare](docs/production.md#automatic-production-releases). Append schema changes as new numbered SQL files. The Neon speech function has a separate deployment command.

## Verify

Install Chromium with `pnpm exec playwright install chromium` and run `pnpm check:launch`. This checks types, lint, database migrations, Worker behavior, guest and connected browsers, the built shell and a Worker packaging dry run. It does not publish the site or run migrations on a cloud database.

For the Plus UI alone, run `pnpm test:membership`. This uses simulated Auth and Stripe responses. See the [billing checklist](docs/billing.md#verify-before-launch) for hosted Checkout and provider checks.

With the dev server running, `pnpm inspect` captures desktop and mobile screenshots using Playwright MCP in an isolated browser under `tmp/inspection`. The browser suite also checks the reader with axe, controls playback at three speeds and tests source preferences, swaps, archived versions, mobile and desktop lookup, onboarding and practice.

With the local model and speech engine ready, run `pnpm verify:live` to fetch two editorial feeds and a custom NASA article. The check generates lessons, round-trips Markdown and verifies speech timing and translation coverage. It writes the generated Markdown to `tmp/live`. External publishers and model outputs can change. To test just one connector, append `sciencedaily`, `bbc`, `custom` or `gutenberg` to the command.

## Sources and assets

[theme.css](src/styles/theme.css) defines the Soft Lavender palette and layout dimensions. The reader pairs Space Indigo text with a light Seashell surface. Dark mode uses Space Indigo as the background. Richer plum tones distinguish controls and saved words. The [column](src/components/Column.tsx) uses SVG. Fonts are served locally through Fontsource.

Connected lessons get a [Pilar engraving](docs/illustrations.md). A suitable article image guides the drawing. When the image is missing or unrelated, Pilar illustrates the main subject of the passage. Pilar checks the finished drawing against the reading and its visual style, then automatically retries rejected covers. Each approved cover stays with its edition in [private R2 storage](docs/backend.md#lesson-images). Built-in engravings cover sample readings and serve as fallbacks. Select a supported noun to see its illustration in the translation popup and dictionary. The local picture bank includes 72 concepts.

The bundled lessons use original learner-level texts with per-lesson links to UNESCO and the Acropolis Museum. Drum 14 draws on [The Parthenon Gallery](https://www.theacropolismuseum.gr/en/exhibit-halls/parthenon-gallery).

- To regenerate the Russian recordings with the local Piper Dmitri model and alignment data, run `uv run scripts/audio.py`. The script verifies model checksums.
- To regenerate the four additional Russian source samples, run `node scripts/source-audio.mjs`.
- To rebuild the other four samples, run `node scripts/starter-audio.ts`.

The five public previews use [prerecorded ElevenLabs audio](docs/backend.md#public-samples). The local authoring commands above replace those recordings with local speech. The included audio is ready to use for development and frontend builds.

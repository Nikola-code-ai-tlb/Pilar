# Pilar lesson illustrations

[Light theme preview](illustrations-light.png) · [Dark theme preview](illustrations-dark.png)

## How a reading gets its image

The [reader](../src/components/Artwork.tsx) displays the cover saved with each edition. It can reopen earlier versions after a swap. A missing cover, network error or decoding error restores a local engraving for the story or topic. Older readings use that same fallback. The guest course includes a matching engraving for each of its 14 stories and the four source samples.

When creating a connected lesson, Pilar looks for a publisher’s Open Graph or Twitter image, then an image inside the article, then an RSS or Atom media image. The [Worker](../worker/artwork.ts) requests it with no browser cookies or credentials. The image host must be public and use HTTPS. Built-in feeds are restricted to their publisher and listed image hosts, including after redirects. The Worker accepts JPEG, PNG and WebP up to 2 MiB with matching headers and file signatures. It ignores common logo and tracking assets. A pasted passage never triggers a remote image request.

The Worker prepares two visual references. Cloudflare Images makes small JPEGs of the selected photo and the local engraving for that story or topic. [Gemma](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/) reads the adapted passage, describes its focal point and checks whether the photo fits. If it rejects the photo, Gemma reads the passage again without it. If that step is unavailable, Pilar uses the adapted titles. The original snippet, signed image URLs and learner answers stay out of the image prompt.

[FLUX.2 Klein](https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/) draws a wide engraving, taking the subject from the article photo and the ink, hatching and lavender sun from the local illustration. For missing or unrelated photos, or if the photo render fails, it uses the passage subject with the same style reference. A missing style reference leaves the written art direction in place. The reader blends the illustration into the page in both themes. Check factual details against the linked article.

## Automatic review and redraws

The [cover reviewer](../worker/coverReview.ts) checks the actual file dimensions and asks Gemma to inspect the drawing against the adapted reading and any selected photo. It checks the subject, distinctive details, plausible geometry and anatomy, the indigo engraving and lavender disc, and a clear composition without lettering or branding. The reviewer does not see the illustrator’s proposed subject. Only an explicit `PASS` lets Pilar save the drawing. These checks can still miss errors or reject good illustrations.

A rejection can trigger one immediate redraw with a targeted correction. For example, a wrong subject sends Pilar back to the text, while a distorted landmark calls for closer attention to the reference. The replacement must pass the same review. Incomplete reviews and service failures leave the bundled engraving in place.

If a new daily lesson, swap or extra reading is published without an approved cover, Pilar automatically queues it for up to three further attempts from the passage. Each scheduled attempt gets one render and the same review. These attempts use no learner request slots. A visible reader picks up an approved cover on its regular library refresh. If all attempts fail, the bundled engraving remains available.

Pilar saves the approved illustration privately with the recording. The browser fetches it from an authenticated same-origin endpoint. See [setup and usage](backend.md#lesson-images). A failed render or upload leaves the built-in engraving in place. Local Ollama and guest sessions use bundled illustrations and make no Workers AI requests.

## Updating an archive

The scheduled Worker can fill missing covers and upgrade legacy `publisher` and `generated` covers on released lessons, including extra readings and earlier versions. For a manual archive upgrade, queue reviewed lesson and owner IDs in `pilar.archive_artwork` after checking the target and a recovery point. An archived publisher photo can serve as the reference directly. A public image URL is optional for built-in sources. The queue is private and has no browser endpoint.

To reject a photo-based illustration after review, queue that specific `reference` edition with a null image URL. Pilar redraws it from the passage. An approved `subject` edition is final.

Every 15 minutes the Worker takes up to seven requests, processing two at once. A successful save merges only the artwork type into the existing lesson and removes its queue entry before retiring the previous file. The job skips future deliveries and accounts awaiting deletion. A failed item has up to three attempts, then stays in the queue for inspection. This uses no learner request slots. Verify both the saved cover type and its private object before closing the update.

## Illustrated words

The [local picture bank](../public/noun-bank.webp) contains 72 original spot engravings. [The index](../src/nouns.ts) lists them in reading order, six across. The glossary can mark a concrete noun with a matching picture ID in any language. Older and bundled glosses use exact noun meanings, including aliases such as “pillar” for “column”. When there is no match the word stays text-only. The dictionary shows the picture beside the entry and again after **Reveal word**. It stays hidden during recall. Looking up words makes no model requests.

The new assets were generated as sheets of separate engravings and exported to WebP. Use the same indigo, cream and muted mauve palette for additions. Noun icons should be legible at 40 pixels, with a single object and white margins. The 28 added panoramas cover archive stories and the new topics. The first eight category images are described below.

## Original category artwork

The reference is [the original Acropolis](../public/acropolis.png). The History & Archaeology hero keeps the original engraving with its existing lavender screen tint. The seven companion pieces were generated from that reference using the built-in image generation tool.

## Prompt set

For each illustration I used the shared prompt below, substituting the category for `CATEGORY` and the matching paragraph for `SUBJECT`. The Acropolis was the only reference supplied to each call.

```text
Use case: stylized-concept. Produce ONE new horizontal editorial hero spot illustration in the exact engraving style of the supplied Acropolis art. Treat the supplied image as an artistic reference for scale, composition, ink density, negative space and line technique only. You are illustrating “CATEGORY” for the same fine press reading series. Replace the entire subject: there must be NO Acropolis, NO temple, NO Greek columns and NO remnants of the reference building.

SUBJECT

Art direction: exquisite 19th-century copperplate etching with very fine confident crosshatching and stippling, detailed dark recesses, bright cream paper highlights, delicate atmospheric depth and tapering hand-etched edges. One confident silhouette readable when scaled to 190 pixels wide. Use the Soft Lavender colorway throughout: monochrome dusky indigo and smoky plum engraving (#22223b, #4a4e69) with pale lilac-ash shadows and very subtle blush-beige and seashell highlights. Behind the subject a SINGLE flat muted medium lavender-mauve circular sun (#a383ba), subtly printed grain, no rays, placed left of center like in the reference with the lower portion occluded. Disc diameter about 27% of canvas width. NO warm orange, red or saturated colors. A clean pure-white featureless background at the margins all around, including between objects. No sky fill, no cast rectangle or paper edge.

Layout: extra-wide panoramic landscape 2.7:1 as in the reference. One complete low horizontal vignette. The main object fills the center-right of the artwork, the peripheral details taper away at left and right, and a very fine, softly fading engraved base stretches nearly the full width. Keep the art and sun completely inside the frame with small clean margins, no cutoff at top or sides. No border, panels, caption, labels, letters, typography, brand marks or watermark. This is the illustration asset alone, not a website mockup.
```

### [Science & Nature](../public/heroes/science.webp)

A naturalist’s plate set on a low rocky woodland knoll. A large, anatomically convincing swallowtail butterfly, patterned open wings seen at a slight three-quarter angle, alights on one exquisite arching wildflower. The butterfly is the strong legible central subject, boldly silhouetted against the disc. Below and to its right are a few curved fern fronds, small daisy-like flowers and detailed leaves. The base of the knoll recedes into very faint, low distant wooded hills to the left. Keep the upper silhouette airy and easily readable; no birds here.

### [World News](../public/heroes/news.webp)

A picturesque old newspaper kiosk at an international city square, seen in three-quarter view. A shallow peaked cornice, awning, a small round analog clock with simple tick marks on the roof, and rows of folded broadsheets in angled outdoor racks. Make the broadsheets immediately recognizable by dark print columns and illustration blocks made of abstract fine hatch strokes only. NO readable words or letters. The large kiosk is the focal point. Far to the left, a low distant silhouette of towers and rooftops, three tiny birds above them, and at the right one slim ornate street lamp. A few light paving stones taper off at the base. No people.

### [Literature](../public/heroes/literature.webp)

A beautiful still life of literature. A large open antiquarian volume in the foreground with a gracefully arched spine, gently fanning ivory pages and a narrow trailing ribbon bookmark; the book rests diagonally in front of a low stack of three handsome leather-bound books with raised spine bands at right. A classic dark glass inkwell holds one large delicately engraved writing feather pointing up toward the left, its tip silhouetted against the colored sun. A tiny olive sprig and subtle stippled shadows beneath the books. Tiny abstract ink hatches suggest lines of print, no letters. Clear simple silhouette. No landscape, birds or architecture.

### [Technology](../public/heroes/technology.webp)

An elegant radio astronomy observatory on a low ridge. One iconic large modern parabolic radio telescope dish, angled upward to the left with exquisitely engraved mesh, slender feed supports and a substantial steel truss mount, dominates the center-right; its graceful bowl overlaps the lavender disc. Two much smaller radio dishes recede on the low hillside at the left, with faint distant hills in the background and a few shrubs at the base. Make the open, circular precision-engineered antenna instantly recognizable; no satellite in the sky, no stars or birds.

### [Everyday Culture](../public/heroes/culture.webp)

A welcoming single-storey European café in a small garden terrace on a quiet cobbled street, in three-quarter view. Illustrate the entire freestanding, low one-story building, including a COMPLETE shallow sloped TILE ROOF with a clear peak and a small chimney surrounded by white sky. Allow an ample visible white margin above its highest point. Emphasize an inviting broad striped canvas awning, tall arched windows, flower boxes and climbing vines. Just outside, two little round café tables with bentwood chairs, one small coffee cup and a bicycle leaning against the facade at right. A single slender potted tree; very faint distant rooftops to the left and three tiny birds. Everything in one unified low vignette. The terrace, striped awning and chairs are the focal point. No signs, lettering or people. No second floor or upper-story windows. No cropping anywhere along the top.

### [Geography](../public/heroes/geography.webp)

A spectacular alpine glacial valley. A strong, sharply peaked snow-streaked mountain dominates the center-right like a study of the Matterhorn, rising above layered smaller ridges tapering down toward the left. Below, a narrow silvery lake with a curving river leads between the hills and into the foreground. A few distinct dark conifers frame the right edge; three tiny birds at left. Detailed engraved strata of rock, snowfields, and misty lighter hills. A clearly legible mountainous silhouette, no buildings, no humans.

### [Custom reading](../public/heroes/custom.webp)

An intimate writer’s desk vignette, anchored by one striking vintage mechanical typewriter with shiny round keys, on the center-right in three-quarter view. A single pale blank sheet curves naturally up from the platen roller in front of the lavender disc. A small, loose stack of dog-eared manuscript pages with a slim graphite pencil on the left; a sprig of olive leaves lies on the desk at the right. The typewriter keyboard has dots of light instead of legible letters. Delicate stippled grounding shadows, no desk edge, no birds, no landscape, no books or quill.

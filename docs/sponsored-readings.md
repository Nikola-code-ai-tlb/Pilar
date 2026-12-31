# A first sponsored reading for Pilar

## What to sell

Offer one publisher a 30-day placement after completed practice. Start with a Spanish A2 story of 100–150 words, an English translation and one link to the publisher’s book or free chapter. The publisher pays for the placement and the editorial work. Readers can skip it, translate it, or hide that sponsor. Their quiz result, saved words and daily requests are unaffected.

Sell the first campaign for **US$300 fixed** as a pricing experiment. Take half after the brief is signed and half once the approved article is live. Include one round of revisions, a phone and desktop proof, and a short end-of-campaign report. Offer a US$100 second translation only after checking reviewer cost. Extend the run at no charge for days the agreed placement was unavailable. Quote no minimum readership until Pilar can substantiate one.

The current implementation has one sponsor across the site. Readers who finish practice see the same name, short message and link. Readers in a language with a supplied article also get a **Read sponsored article** button. Choose a message that works across languages. The level label describes the text and does not restrict who sees it. There is no automated rotation, in-app billing for sponsors or automatic end date. Sell one slot at a time.

## First prospects

These are proposed buyers. The links establish product fit only. No organization has agreed to participate.

| Priority | Prospect and likely buyer | Article and offer to pitch | Success signal |
| --- | --- | --- | --- |
| 1 | [Difusión](https://difusion.com/tienda/adultos-material-complementario-lecturas), marketing lead for Spanish graded readers | An A2 mystery at a Madrid market, with an approved link to a graded reader | Sample chapter downloads |
| 2 | [ALMA Edizioni](https://www.almaedizioni.it/prodotto/linea-a-2/), Italian reader series editor or digital sales lead | A short original encounter on the Rome metro, with an invitation to explore an Italian reader with audio | Book page visits and code redemptions |
| 3 | [don Quijote](https://www.donquijote.org/study-spanish-in-latin-america-or-spain/), language school partnerships | A student’s first afternoon in Salamanca, with a city guide linked from the sponsor name | Guide downloads or course enquiries |
| 4 | [Lingoda](https://www.lingoda.com/en/pricing/), partnerships lead for live classes | A short French dialogue about joining a conversation class | Trial signups attributed to the campaign link |

Publishers are the best first call because they already have graded content, reviewers and a natural follow-up to an article. If learners respond better to the new sports sections, test club education teams, licensed fan publishers or sports museums with a match-day vocabulary story. Avoid betting, speculative finance and unverified health claims. Decline offers to influence normal source selection or turn the quiz into a product endorsement.

## Pilot economics

Illustrative inputs in US dollars, before overhead and tax. Replace the assumed labor rates with actual quotes.

| Item | Calculation | Amount |
| --- | --- | ---: |
| Placement revenue | One campaign | 300 |
| Editing, sales and reporting | 3 hours × 35 | −105 |
| Independent language review | 1 hour × 45 | −45 |
| Hosting and contingency allowance | Per campaign | −20 |
| Contribution | 300 − 170 | **130** |

Break-even on these assumptions is $170. One filled slot per month at this price yields $3,600 annual revenue and $1,560 contribution if all twelve months sell at the pilot price. A second language, licensing costs, discounts and extra revisions change the margin.

For a buyer willing to pay $30 per incremental sale, a $300 placement needs ten incremental sales. If 5% of visitors buy, that implies 200 campaign visits. Discuss the buyer’s real conversion rate before quoting. If the audience cannot support that target, sell an approved content production package with reusable copy or defer the deal.

## Measure honestly

1. Before pitching, estimate the potential audience from a read-only report of completed practice for the previous 30 days. Limit the report to aggregate counts of completed lesson records per target language. Retakes update the record, guests are absent, and hidden sponsors reduce exposure. Do not report these counts as impressions.
2. Ask the sponsor to supply one campaign-specific HTTPS destination and report aggregate visits, purchases and code redemptions. Use a common campaign code such as PILARREAD. Never put a learner ID, quiz score, writing or lesson link in that URL. No third-party script, pixel, ad network or outbound request is needed to open the story.
3. Provide the approved creative, run dates, proof screenshots and the sponsor’s aggregate outcomes. The sponsor link is visible before the article opens, so clicks alone cannot establish completed reads. The current app counts neither views nor article completions. Do not invoice per read.
4. If buyers need verified reading volume, first design a separate reviewed measurement feature with clear disclosure. Define a qualified read in advance, for example an explicit open, 30 seconds in a visible tab and arrival at the last paragraph. Deduplicate and exclude automated traffic and staff tests, report only campaign totals, and agree on deletion and dispute handling before charging by volume.

## How to run the first month

- **Week 1.** Confirm Spanish practice volume, prepare an original sample, confirm the sponsor owns any material it supplies and agree on who can translate, approve and reuse it. Send individual pitches only after the owner authorizes outreach.
- **Week 2.** Ask for one reader action, a measurable target, a budget and a reviewer. Agree on the price, dates, countries, landing page, approval deadline and cancellation terms in writing. Pause if the advertiser requests individual learner data.
- **Week 3.** Have a fluent reviewer verify the story, level, translations, links and claims. Check contrast and ad labels on phones and desktop, in both themes. For US placements, review the [FTC guidance on native advertising](https://www.ftc.gov/business-guidance/resources/native-advertising-guide-businesses). Keep the ad label visible before opening and identify the advertiser inside the article. Confirm the requirements in the markets served.
- **Week 4 and after.** Publish only the signed-off version. Schedule a removal date with the release owner. Check the link and visibility weekly. Remove the campaign on time, collect the final partner report and ask for renewal only if outcomes justify the next fee. Stop early on a misleading claim or broken destination.

### Draft pitch

> We’re testing one optional reading after language practice in Pilar. Would you be interested in a 30-day Spanish A2 feature that leads readers to a free chapter of one of your graded books? We would edit the story, include an English translation and send you a mobile preview for approval. The pilot is US$300, with no guaranteed reach. Could we compare your target cost per download with our recent practice volume before deciding whether to proceed?

## Configuration for an approved placement

Use the public build settings in [the environment template](../.env.example). The following example is fictional test copy. Keep these variables empty outside a test or an approved campaign.

```dotenv
VITE_SPONSOR_NAME=Sample Press
VITE_SPONSOR_MESSAGE=Short mysteries for Spanish learners.
VITE_SPONSOR_URL=https://example.test/pilar
VITE_SPONSOR_ARTICLES='{"es":{"title":"La llave del mercado","level":"A2","paragraphs":["Al cerrar su puesto, Lola encontró una llave azul debajo de las naranjas.","A la mañana siguiente, un niño le enseñó una caja azul. Dentro había una carta para ella."],"translations":{"en":["As she closed her stall, Lola found a blue key under the oranges.","The next morning, a boy showed her a blue box. Inside was a letter for her."]}}}'
```

Run the optional-provider tests with `pnpm test:pilot`. Check the configured build in staging, including a language without an article. Clear all four settings and rebuild to remove the sponsor. The email-only beta explicitly clears them. These settings are public. Never store payment credentials or draft partner terms here.

# Pilar Plus

**US$3 a month, including applicable tax.** Free accounts get up to five manual lesson requests per UTC day. Plus increases that to ten total. Starting a track, swapping a reading or requesting an extra lesson consumes one request, even if generation fails. The allowance prompt links eligible Free readers to the existing membership screen. It does not open Checkout automatically. Both plans share the same daily service capacity, two active schedules per account, reader, practice, progress and daily delivery.

**Sign in for Plus** opens a plan review after sign-in. Readers can also choose **Profile & settings → Membership & billing**. Stripe hosts checkout and may display a local currency. Receipts and transaction support come through [Link](https://docs.stripe.com/payments/managed-payments/how-it-works). The subscription renews monthly until canceled. **Manage or cancel Plus** opens the Stripe portal. Cancellation takes effect at the end of the paid period.

Pilar requests [Managed Payments](https://docs.stripe.com/payments/managed-payments/update-checkout) on hosted subscription Checkout Sessions. The integration never falls back to direct payments and omits `automatic_tax`. The [plan validator](../worker/billingPlan.ts) requires Stripe’s [personal-use SaaS code](https://docs.stripe.com/tax/tax-codes) `txcd_10103000`. Verify [product and account eligibility](https://docs.stripe.com/payments/managed-payments/eligibility), classification and customer terms before enabling live purchases.

## Sales locations

For live purchases, the [Worker](../worker/markets.ts) checks Cloudflare’s country estimate against the configured markets for a US seller. A reader must confirm the displayed billing country. The Worker rechecks the country at checkout and rejects mismatches. If the location is unknown or unavailable, existing subscribers can still manage billing and readers retain free access. Sandbox checkout skips this country check.

Review [Managed Payments tax coverage](https://docs.stripe.com/payments/managed-payments/tax-compliance) before changing the market list. Country confirmation does not verify the final payment address. Check tax outcomes and investigate mismatches in Stripe.

## Configure a sandbox

1. Use an isolated [Stripe sandbox](https://docs.stripe.com/sandboxes), a separate HTTPS staging Worker and a separate Neon branch. Apply all [migrations](../neon/migrations/), including [0008 for billing](../neon/migrations/0008_memberships.sql) and [0009 for Plus limits](../neon/migrations/0009_plus_allowance.sql). Keep production Auth, customer mappings and credentials out of staging. Test and live records are keyed separately, but two sandboxes both use test mode. Never switch Stripe accounts or sandboxes underneath an existing database. The production hosts `hellopilar.com`, `www.hellopilar.com` and `pilar.nikolamarkovic-idea.workers.dev` refuse test keys.
2. Enable Managed Payments in the intended environment. Check the business name, statement descriptor, monitored support address, product description, renewal terms, privacy policy and refund policy. Create an active product with the reviewed tax code. Use one active flat-rate, licensed, per-unit Price for USD 3 every month with `tax_behavior=inclusive`. Avoid adding other price variants or promotions.
3. Create a dedicated [customer portal configuration](https://docs.stripe.com/customer-management/integrate-customer-portal) for Pilar. Leave the account's default portal untouched. Enable invoice history, payment method updates and cancellation at the end of the billing period. Disable subscription plan and quantity changes. Verify renewal notices, payment failure notifications and authentication reminders. Leave the hosted Checkout and portal domains at Stripe's defaults.
4. Create a [webhook endpoint](https://docs.stripe.com/webhooks) for **this account** at `<BILLING_ORIGIN>/api/billing/webhook`. Choose snapshot events with the SDK's API version `2026-12-16.endive`. Select all [required events](../scripts/verify-billing.mjs) individually.

| Group | Events |
| --- | --- |
| Checkout | `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` |
| Subscriptions | `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.paused`, `customer.subscription.resumed`, `customer.subscription.deleted` |
| Invoices | `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`, `invoice.finalization_failed` |
| Review | `charge.dispute.created`, `charge.refunded`, `radar.early_fraud_warning.created` |

Use a [restricted secret key](https://docs.stripe.com/keys) with only the permissions needed for Customer and Checkout Session creation and retrieval, portal session creation, and read access to products, prices, portal configurations, subscriptions, invoices, invoice payments and charges. The deployment check also reads webhook endpoints. Confirm effective permissions with sandbox API logs and rotate exposed credentials. Keep secrets in the Worker secret store and the protected deployment environment. Never put them in source control, browser settings or command arguments.

| Setting | Meaning |
| --- | --- |
| `VITE_BILLING` | Public UI switch for connected builds. Use `true` to expose account billing. |
| `BILLING_ORIGIN` | Worker HTTPS origin matching the public app and webhook, without a trailing slash. |
| `STRIPE_SECRET_KEY` | Restricted key for this environment. |
| `STRIPE_PRICE_ID` | Recurring Price ID from the same account and mode. |
| `STRIPE_PORTAL_CONFIGURATION_ID` | Active Pilar portal configuration ID starting with `bpc_` in the same Stripe account and mode. Pilar passes this ID explicitly when opening the portal. |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for this exact endpoint. |
| `BILLING_CHECKOUT` | Set to `true` to allow new Checkout Sessions. Set to `false` to pause sales while retaining account access, webhooks and portal sessions. |
| `BILLING_MANAGED_APPROVED` | Set to `true` for live checkout only after confirming Managed Payments eligibility and tax classification with Stripe. This records operator confirmation. |
| `BILLING_SERBIA` | Defaults to `false`. The Serbia exception requires a separate review of the US seller’s VAT registration status. See the [settings template](../.env.billing.example). |

## Verify before launch

Run these commands from the project with Node 24. The first two use local fixtures. The last performs read-only Stripe checks using the ignored `.env.billing` file or process settings.

```sh
node --experimental-transform-types --test worker/billing.test.mjs
pnpm test:membership
pnpm production:billing
```

The preflight checks the price, product tax code, portal, webhook registration and event coverage. Stripe only returns a signing secret at creation. A passing preflight cannot prove delivery, payment acceptance, Managed Payments approval, classification or cancellation. Complete the following checks and record the results privately before release.

- Start with `BILLING_CHECKOUT=false`. Verify a signed sandbox delivery to the deployed endpoint, including the expected HTTP 200 in Stripe. A malformed signature must fail. Enable purchases on staging only after the provider checks pass.
- Use two verified sandbox readers. Confirm a real hosted checkout shows the intended product, renewal terms, inclusive pricing, merchant and local currency. Test cancellation before paying, a decline, a successful payment and a duplicate click. Verify one subscription and one customer per reader, and inspect tax treatment and the receipt for representative supported locations.
- Verify the free reader can reserve five manual requests and the paid reader ten on the same UTC day. Check the next request is denied in each case. Space requests to respect the two-per-15-second throttle and use isolated service budgets.
- Verify the second reader cannot access the first reader's account or portal. Check delayed payment, failed renewal, recovery, a refund and cancellation through the portal. Reopen membership to verify each change. Confirm webhook receipts and review alerts for the corresponding subscription. Re-deliver a signed event to check deduplication.
- Repeat the configuration checks against live settings with purchases paused. Verify the correct secret with a signed delivery in that environment. Use the approved live product and enable new purchases only after sign-off. Keep previous subscriber management available if migrating away from public Payment Links. Reconcile any historic subscribers directly with Stripe before inviting them to subscribe again.

## Operations and account deletion

Each linked membership check reads Stripe directly. Plus requires an active subscription with the configured price, a paid latest invoice and time remaining in the paid period. Pending and overdue subscriptions block another purchase. Browser redirects never grant status. Existing open sessions are reused, with persistent idempotency keys covering retries.

The first five daily requests work without a Stripe lookup. For requests six through ten, the Worker verifies Plus and [Postgres](../neon/migrations/0009_plus_allowance.sql) checks the paid period and reserves capacity atomically. Upgrading does not reset the day’s count. Pausing new sales leaves the extra requests available to active subscribers.

Signed events are deduplicated per subscription and mode. The database stores provider identifiers, timestamps and review flags. It stores no card data or webhook payloads. Monitor webhook delivery failures in Stripe, Worker `billing_review` alerts, and the private review queue. Investigate invoices, refunds, disputes and fraud warnings in the matching Stripe environment. Review the latest payment and subscription independently, coordinate with Link support and clear `needs_review` for the specific resolved event and subscription.

```sql
select livemode, event_id, subscription_id, event_type, occurred_at
from pilar.billing_events where needs_review order by received_at;
```

Pausing checkout preserves renewals. Expire open Checkout Sessions through Stripe if sales must stop immediately. Retain billing keys, the portal, webhooks and the membership UI until all subscriptions are settled. A client rollback cannot cancel a subscription.

An account deletion request blocks new checkout attempts and leaves portal access available. The request itself does **not** cancel a subscription. Follow the [account verification process](beta.md#data-requests), then inspect the billing mapping privately.

```sql
select a.user_id, a.livemode, a.customer_id, a.session_id, d.requested_at
from pilar.billing_accounts a join pilar.deletion_requests d using (user_id)
order by d.requested_at;
```

For the verified pending request, resolve outstanding reviews, expire open sessions, reconcile pending payments and confirm renewals have stopped in Stripe. Check all matching environments. Recheck the request and account immediately before removal. Remove the exact billing mapping only once settled. This cascades to its event receipts. A database constraint prevents accidental deletion of a linked Neon identity until this step is complete. Complete the identity and audio cleanup in the account guide and verify the result. Stripe may retain payment records separately.

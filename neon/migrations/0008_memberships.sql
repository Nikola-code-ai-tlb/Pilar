-- A verified account owns one dedicated Stripe Customer. Never match on email.
-- The operator must settle billing before removing an identity (docs/billing.md).
create table pilar.billing_accounts (
  user_id pilar.account_id not null references neon_auth."user"(id) on delete restrict,
  livemode boolean not null,
  customer_key uuid not null unique default gen_random_uuid(),
  customer_id text check (customer_id ~ '^cus_[a-zA-Z0-9]+$'),
  checkout_key uuid not null unique default gen_random_uuid(),
  session_id text unique,
  checkout_at timestamptz not null default now(),
  portal_at timestamptz,
  primary key (user_id, livemode),
  unique (customer_id, livemode)
);

-- Append-only receipts, independent of delivery order. Keep Stripe as the source
-- of current status. One payment may be associated with several subscriptions.
create table pilar.billing_events (
  event_id text not null,
  subscription_id text not null,
  customer_id text not null,
  livemode boolean not null,
  event_type text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  needs_review boolean not null,
  primary key (event_id, subscription_id, livemode),
  foreign key (customer_id, livemode) references pilar.billing_accounts(customer_id, livemode) on delete cascade
);
create index billing_customer on pilar.billing_events(customer_id);
create index billing_review on pilar.billing_events(received_at) where needs_review;
revoke all on pilar.billing_accounts, pilar.billing_events from public;

-- Extra language pairs are generated once for an existing lesson. Bound this
-- work separately from starts, extra lessons and practice submissions.
create table pilar.translation_usage (
  user_id pilar.account_id primary key references neon_auth."user"(id) on delete cascade,
  utc_day date not null,
  attempts integer not null check (attempts > 0)
);
revoke all on pilar.translation_usage from public;

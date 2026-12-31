-- Older practice entries have no automated review. Retakes replace the whole result.
alter table pilar.lesson_history add column review jsonb;

-- Keep practice independent of scheduled and paid lesson allowances.
create table pilar.practice_usage (
  user_id pilar.account_id primary key references neon_auth."user"(id) on delete cascade,
  utc_day date not null,
  attempts integer not null check (attempts > 0)
);
revoke all on pilar.practice_usage from public;

-- Only an operator can queue missing artwork. No raw article or learner text
-- is needed. A lesson/account deletion also cancels any pending work.
create table pilar.archive_artwork (
  user_id pilar.account_id not null,
  lesson_id uuid not null,
  image_url text check (length(image_url) between 1 and 4096),
  attempts integer not null default 0 check (attempts >= 0),
  retry_at timestamptz not null default now(),
  primary key (user_id,lesson_id),
  foreign key (user_id,lesson_id) references pilar.lessons on delete cascade
);
revoke all on pilar.archive_artwork from public;

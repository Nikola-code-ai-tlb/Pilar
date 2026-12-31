-- Independent UTC limits protect daily deliveries when readers start or swap lessons.
-- The operator can change either daily_limit without redeploying. Zero pauses new work.
create table pilar.generation_budget (
  kind text primary key check (kind in ('manual', 'scheduled')),
  daily_limit integer not null check (daily_limit >= 0),
  utc_day date not null default (now() at time zone 'UTC')::date,
  attempts integer not null default 0 check (attempts >= 0)
);
revoke all on pilar.generation_budget from public;

-- Carry over today's known manual usage. Earlier cron runs had no usage counter.
insert into pilar.generation_budget (kind, daily_limit, attempts) values
  ('manual', 100, (select coalesce(sum(attempts), 0) from pilar.generation_usage
                   where utc_day = (now() at time zone 'UTC')::date)),
  ('scheduled', 60, 0);

create function pilar.reserve_service_generation(category text)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
begin
  -- Concurrent Workers compete for the same row. Check and increment together.
  update pilar.generation_budget
    set utc_day = today, attempts = case when utc_day = today then attempts + 1 else 1 end
    where kind = category and daily_limit > 0
      and (utc_day < today or (utc_day = today and attempts < daily_limit));
  if not found then
    if category = 'scheduled' then
      raise sqlstate 'PT431' using message = 'Daily scheduled generation limit reached.';
    end if;
    raise sqlstate 'PT430' using message = 'Daily manual generation limit reached.';
  end if;
end;
$$;
revoke all on function pilar.reserve_service_generation(text) from public;

-- Keep only the last two reservation times per account for a rolling 15-second window.
alter table pilar.generation_usage
  add column previous_attempt timestamptz,
  add column last_attempt timestamptz;

-- The existing scheduled flag means a manual start that needs a recurring track slot.
-- The original upsert holds the account row lock until all checks commit or roll back.
alter function pilar.reserve_generation(pilar.account_id, boolean) rename to reserve_account_generation;
create function pilar.reserve_generation(owner_id pilar.account_id, scheduled boolean)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform pilar.reserve_account_generation(owner_id, scheduled);
  update pilar.generation_usage
    set previous_attempt = last_attempt, last_attempt = clock_timestamp()
    where user_id = owner_id
      and (previous_attempt is null or previous_attempt <= clock_timestamp() - interval '15 seconds');
  if not found then
    raise sqlstate 'PT432' using message = 'Too many generation requests.';
  end if;
  perform pilar.reserve_service_generation('manual');
end;
$$;
revoke all on function pilar.reserve_generation(pilar.account_id, boolean) from public;

-- Only a due, eligible track costs an attempt. If the limit is reached the exception
-- rolls back the lease too, so no extra cooldown is imposed when the limit resets.
alter function pilar.claim_next_track() rename to lease_next_track;
create function pilar.claim_next_track()
returns setof pilar.tracks language plpgsql security invoker set search_path = '' as $$
begin
  return query select * from pilar.lease_next_track();
  if found then perform pilar.reserve_service_generation('scheduled'); end if;
end;
$$;
revoke all on function pilar.claim_next_track() from public;

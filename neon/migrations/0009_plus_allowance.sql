-- Reserve the first five manual requests without depending on billing. A false
-- result asks the Worker to verify Plus outside this transaction, then retry.
-- Concurrent retries compete for the same account row and service budget.
create function pilar.try_reserve_generation(
  owner_id pilar.account_id, scheduled boolean, paid_until timestamptz
)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
  prior timestamptz;
begin
  if scheduled then perform pilar.require_track_slot(owner_id); end if;
  insert into pilar.generation_usage as usage (user_id, utc_day, attempts)
  values (owner_id, today, 1)
  on conflict (user_id) do update set
    utc_day = excluded.utc_day,
    attempts = case when usage.utc_day = excluded.utc_day then usage.attempts + 1 else 1 end
  where usage.utc_day < excluded.utc_day
     or (usage.utc_day = excluded.utc_day and
         (usage.attempts < 5 or (usage.attempts < 10 and paid_until > clock_timestamp())));

  if not found then
    -- Skip a Stripe read when the rolling throttle would already deny the retry.
    if paid_until is null then
      select previous_attempt into prior from pilar.generation_usage
        where user_id = owner_id and utc_day = today and attempts between 5 and 9;
      if found then
        if prior > clock_timestamp() - interval '15 seconds' then
          raise sqlstate 'PT432' using message = 'Too many generation requests.';
        end if;
        return false;
      end if;
    end if;
    raise sqlstate 'PT429' using message = 'Daily generation limit reached.';
  end if;

  update pilar.generation_usage
    set previous_attempt = last_attempt, last_attempt = clock_timestamp()
    where user_id = owner_id
      and (previous_attempt is null or previous_attempt <= clock_timestamp() - interval '15 seconds');
  if not found then
    raise sqlstate 'PT432' using message = 'Too many generation requests.';
  end if;
  perform pilar.reserve_service_generation('manual');
  return true;
end;
$$;
revoke all on function pilar.try_reserve_generation(pilar.account_id, boolean, timestamptz) from public;

-- Preserve the free-only entry point for earlier Worker versions.
create or replace function pilar.reserve_generation(owner_id pilar.account_id, scheduled boolean)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not pilar.try_reserve_generation(owner_id, scheduled, null) then
    raise sqlstate 'PT429' using message = 'Daily generation limit reached.';
  end if;
end;
$$;
revoke all on function pilar.reserve_generation(pilar.account_id, boolean) from public;

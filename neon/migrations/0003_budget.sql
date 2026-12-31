-- Keep one counter per learner. No request bodies or history of past days.
create table pilar.generation_usage (
  user_id pilar.account_id primary key references neon_auth."user"(id) on delete cascade,
  utc_day date not null,
  attempts integer not null check (attempts > 0)
);

create function pilar.require_track_slot(owner_id pilar.account_id)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  -- Serialize competing starts and resumes for one account through commit.
  perform pg_advisory_xact_lock(hashtextextended('pilar.tracks:' || owner_id::text, 0));
  -- A prepared final lesson clears next_delivery before its actual release.
  if (select count(*) from pilar.tracks t
      where t.user_id = owner_id and not t.paused and t.total_goal_days > 1
        and not exists (
          select from pilar.lessons l
          where l.user_id = t.user_id and l.track_id = t.id and l.day = t.total_goal_days
            and not l.superseded and l.available_at <= now()
        )) >= 2 then
    raise sqlstate 'PT402' using message = 'Active track limit reached.';
  end if;
end;
$$;

-- The Worker calls this before fetching a source, generating text or recording audio.
-- An attempt still counts if an upstream service fails. Cron does not spend this allowance.
create function pilar.reserve_generation(owner_id pilar.account_id, scheduled boolean)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if scheduled then perform pilar.require_track_slot(owner_id); end if;
  insert into pilar.generation_usage as usage (user_id, utc_day, attempts)
  values (owner_id, (now() at time zone 'UTC')::date, 1)
  on conflict (user_id) do update set
    utc_day = excluded.utc_day,
    attempts = case when usage.utc_day = excluded.utc_day then usage.attempts + 1 else 1 end
  where usage.utc_day < excluded.utc_day
     or (usage.utc_day = excluded.utc_day and usage.attempts < 5);
  if not found then
    raise sqlstate 'PT429' using message = 'Daily generation limit reached.';
  end if;
end;
$$;

-- Recheck capacity at publication. Another tab may have filled the last slot during generation.
create function pilar.guard_active_track()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.total_goal_days > 1 and not new.paused and (tg_op = 'INSERT' or old.paused) then
    perform pilar.require_track_slot(new.user_id);
  end if;
  return new;
end;
$$;
create trigger check_active_track before insert or update of paused on pilar.tracks
  for each row execute function pilar.guard_active_track();

revoke all on pilar.generation_usage from public;
revoke all on function pilar.reserve_generation(pilar.account_id,boolean) from public;
revoke all on function pilar.require_track_slot(pilar.account_id) from public;
revoke all on function pilar.guard_active_track() from public;

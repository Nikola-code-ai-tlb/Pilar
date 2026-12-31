-- A null delivery alone cannot distinguish a paused track from a finished one.
-- Setting it to null also prevents a stale publisher from adding a day during a pause.
alter table pilar.tracks add column paused boolean not null default false,
  add constraint paused_delivery check (not paused or (next_delivery is null and leased_until is null));

create function pilar.set_delivery(owner_id pilar.account_id, target_track uuid, pause boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  track pilar.tracks;
  latest pilar.lessons;
  discarded uuid[];
  tz text;
  next_day date;
  slot timestamptz;
begin
  -- Serialize with publication, swaps and preference changes. Repeated requests are idempotent.
  select * into track from pilar.tracks
    where user_id = owner_id and id = target_track for update;
  if not found then raise sqlstate 'PT404' using message = 'Track unavailable.'; end if;
  if track.paused <> pause then
    if pause then
      -- The final lesson can already be queued even though next_delivery is null.
      with pending as (
        delete from pilar.lessons where user_id = owner_id and track_id = target_track
          and not superseded and available_at > clock_timestamp()
        returning id
      )
      select array_agg(id) into discarded from pending;
    end if;
    select * into strict latest from pilar.lessons
      where user_id = owner_id and track_id = target_track and not superseded
      order by day desc limit 1;
    if latest.day >= track.total_goal_days then
      raise sqlstate 'PT409' using message = 'This track is complete.';
    end if;
    if not pause then
      -- Skip missed days. Compute each slot in local calendar time, including across DST.
      tz := track.cron_schedule->>'timezone';
      next_day := greatest((clock_timestamp() at time zone tz)::date, latest.date + 1);
      slot := (next_day + (track.cron_schedule->>'time')::time) at time zone tz;
      if slot <= clock_timestamp() then
        slot := ((next_day + 1) + (track.cron_schedule->>'time')::time) at time zone tz;
      end if;
    end if;
    update pilar.tracks set paused = pause, next_delivery = slot, leased_until = null
      where user_id = owner_id and id = target_track returning * into track;
  end if;
  return jsonb_build_object(
    'track',to_jsonb(track) - array['user_id','created_at','next_delivery','leased_until'],
    'discarded',coalesce(discarded,'{}'::uuid[]));
end;
$$;

-- One failed source should not occupy every 15-minute cron run. Wait at least
-- one full tick, then put a retry behind work that came due during the lease.
create or replace function pilar.claim_next_track()
returns setof pilar.tracks language sql security invoker set search_path = '' as $$
  with candidate as (
    select user_id,id from pilar.tracks
    where next_delivery <= now() + interval '20 minutes'
      and (leased_until is null or leased_until < now())
      and cardinality(pilar.automatic_sources(source_preferences,topic_tags)) > 0
    order by greatest(next_delivery, leased_until), next_delivery
    limit 1 for update skip locked
  )
  update pilar.tracks t set leased_until = now() + interval '30 minutes'
  from candidate c where t.user_id = c.user_id and t.id = c.id returning t.*;
$$;

-- A pause followed by a resume can create a new slot while an earlier job is
-- synthesizing audio. Only the original lease can finish its own job.
create function pilar.publish_claimed_drum(owner_id pilar.account_id, edition jsonb, lease timestamptz)
returns date language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from pilar.tracks
    where user_id = owner_id and id = (edition->>'track_id')::uuid
      and leased_until = lease and lease > clock_timestamp() for update;
  if not found then
    raise sqlstate 'PT409' using message = 'This lesson has changed. Refresh your library.';
  end if;
  return pilar.publish_drum(owner_id,edition);
end;
$$;

revoke all on function pilar.set_delivery(pilar.account_id,uuid,boolean) from public;
revoke all on function pilar.publish_claimed_drum(pilar.account_id,jsonb,timestamptz) from public;

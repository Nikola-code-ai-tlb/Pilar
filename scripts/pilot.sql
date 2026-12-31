-- Private, read-only pilot report. Only retained connected accounts have data here.
-- A learner starts with their first track. The preceding week has a full week of follow-up.
with first_tracks as (
  select distinct on (user_id) user_id, id, created_at
  from pilar.tracks order by user_id, created_at, id
), cohort as (
  -- Count Day 1 even if it was later swapped. Returning requires a subsequent
  -- lesson on the same track on a later UTC date, all within the first 168 hours.
  select t.user_id,
    min(h.completed_at at time zone 'UTC') filter (where l.day = 1) as first_done,
    max(h.completed_at at time zone 'UTC') filter (where l.day > 1) as later_done
  from first_tracks t
  left join pilar.lesson_history h on h.user_id = t.user_id and h.track_id = t.id
    and h.completed_at >= t.created_at and h.completed_at < t.created_at + interval '168 hours'
  left join pilar.lessons l on l.user_id = h.user_id and l.id = h.lesson_id
  where t.created_at >= now() - interval '336 hours' and t.created_at < now() - interval '168 hours'
  group by t.user_id
), activity as (
  -- Re-submitting an edition replaces its stored completion time.
  select count(distinct user_id) as active_learners_7d, count(*) as completed_editions_7d
  from pilar.lesson_history
  where completed_at between now() - interval '168 hours' and now()
)
select
  (select count(*) from first_tracks
    where created_at between now() - interval '168 hours' and now()) as new_learners_7d,
  (select count(*) from cohort) as cohort_learners,
  (select count(first_done) from cohort) as cohort_completed_first,
  (select count(*) from cohort where later_done::date > first_done::date) as cohort_returned,
  activity.*,
  -- Includes archived editions. Swaps inherit the original release timestamp.
  -- Check provider usage separately for actual R2 writes and generation costs.
  (select count(*) from pilar.lessons
    where available_at between now() - interval '168 hours' and now()
      and content->'audio' ?& array['native','slow']) as audio_pairs_released_7d,
  (select count(*) from pilar.tracks t join neon_auth."user" u on u.id = t.user_id
    where u."emailVerified" is true and u.banned is not true and t.next_delivery < now()
    and cardinality(pilar.automatic_sources(t.source_preferences, t.topic_tags)) > 0) as overdue_tracks
from activity;

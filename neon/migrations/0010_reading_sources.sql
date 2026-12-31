-- Expand the existing allowlists and retain the manual-only custom connector.
-- This migration needs review before deployment because it replaces checks and functions.
alter table pilar.tracks
  drop constraint tracks_source_preferences_check,
  add constraint tracks_source_preferences_check check (
    jsonb_typeof(source_preferences) = 'object'
    and source_preferences - array['acropolis','smithsonian','sciencedaily','bbc','unesco','gutenberg',
      'guardian','bbc_sport','espn','sky','nasa','cnbc','aljazeera','custom'] = '{}'::jsonb
    and not source_preferences @? '$.* ? (@ != "active" && @ != "prioritized" && @ != "hidden")'
  ),
  drop constraint tracks_topic_tags_check,
  add constraint tracks_topic_tags_check check (topic_tags <@ array[
    'History & Archaeology','Everyday Culture','Literature','Geography','World News','Europe','US News',
    'Politics','Business','Sports','Football','Basketball','Tennis','Formula 1',
    'Science & Nature','Technology','Climate','Health','Space'
  ]);

-- Keep in sync with src/model.ts. Used by scheduling and publication.
create or replace function pilar.automatic_sources(preferences jsonb,tags text[])
returns text[] language sql immutable security invoker set search_path = '' as $$
  select array(
    select id from (values
      ('acropolis',array['History & Archaeology','Everyday Culture']),
      ('bbc_sport',array['Sports','Football','Basketball','Tennis','Formula 1']),
      ('bbc',array['World News','Europe','Politics','Business','Health','Science & Nature','Everyday Culture','Technology']),
      ('smithsonian',array['History & Archaeology','Everyday Culture','Science & Nature']),
      ('sciencedaily',array['Science & Nature','History & Archaeology','Technology','Climate','Health','Space']),
      ('espn',array['Sports','Football','Basketball','Tennis','Formula 1']),
      ('sky',array['World News','US News','Politics','Business']),
      ('nasa',array['Space']),
      ('cnbc',array['Business']),
      ('aljazeera',array['World News']),
      ('guardian',array['World News','Literature','Technology','Geography','Europe','US News','Politics',
        'Business','Climate','Sports','Football','Basketball','Tennis','Formula 1']),
      ('unesco',array['Geography','History & Archaeology','Everyday Culture']),
      ('gutenberg',array['Literature'])
    ) sources(id,topics)
    where preferences->>id is distinct from 'hidden' and (cardinality(tags)=0 or topics && tags)
  )
$$;

-- Changing sections at the same publisher (e.g. football to tennis) also
-- invalidates a queued article. Keep all already released editions intact.
create or replace function pilar.set_source_preferences(owner_id pilar.account_id, target_track uuid,
                                                       preferences jsonb, tags text[])
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  track pilar.tracks;
  retry_at timestamptz;
  discarded uuid[];
begin
  update pilar.tracks set source_preferences = preferences, topic_tags = tags, leased_until = null
  where user_id = owner_id and id = target_track returning * into track;
  if not found then raise sqlstate 'PT404' using message = 'Track unavailable.'; end if;
  with pending as (
    delete from pilar.lessons where user_id = owner_id and track_id = target_track
      and not superseded and available_at > clock_timestamp()
      and (connector_id <> all(pilar.automatic_sources(preferences,tags))
        or (cardinality(tags) > 0 and content->>'source_topic' <> all(tags)))
    returning id,available_at
  )
  select min(available_at),array_agg(id) into retry_at,discarded from pending;
  if retry_at is not null then
    update pilar.tracks set next_delivery = retry_at where user_id = owner_id and id = target_track;
  end if;
  return jsonb_build_object(
    'track',to_jsonb(track) - array['user_id','created_at','next_delivery','leased_until'],
    'discarded',coalesce(discarded,'{}'::uuid[]));
end;
$$;

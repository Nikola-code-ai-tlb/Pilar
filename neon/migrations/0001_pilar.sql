-- Apply as the server role after enabling managed Neon Auth on this database.
-- Neither the Data API nor browser roles need access to these objects.
create schema pilar;
revoke all on schema pilar from public;

-- Preserve the managed identity type without altering the Auth schema.
do $$
declare
  key_type regtype := (
    select atttypid from pg_attribute
    where attrelid = 'neon_auth."user"'::regclass and attname = 'id' and not attisdropped
  );
begin
  if key_type = 'uuid'::regtype then
    create domain pilar.account_id as uuid;
  elsif key_type in ('text'::regtype, 'varchar'::regtype) then
    create domain pilar.account_id as text;
  else
    raise exception 'Unsupported type for neon_auth."user".id. Enable managed Neon Auth first.';
  end if;
end;
$$;

-- Keep the original track, release date and generated edition distinct from a learner's result.
create table pilar.tracks (
  user_id pilar.account_id not null references neon_auth."user"(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  target_lang text not null check (target_lang ~ '^[a-z]{2,3}$'),
  baseline_cefr text not null check (baseline_cefr in ('A0','A1','A2','B1','B2','C1','C2')),
  known_langs text[] not null check (cardinality(known_langs) > 0),
  path_topic text not null,
  goal_spec text not null,
  total_goal_days integer not null check (total_goal_days > 0),
  architectural_order text not null check (architectural_order in ('doric','ionic','corinthian')),
  cron_schedule jsonb not null check (cron_schedule ?& array['time','timezone','minutes']),
  source_preferences jsonb not null default '{}'::jsonb
    check (jsonb_typeof(source_preferences) = 'object'
      and source_preferences - array['acropolis','smithsonian','sciencedaily','bbc','unesco',
                                     'gutenberg','guardian','custom'] = '{}'::jsonb
      and not source_preferences @? '$.* ? (@ != "active" && @ != "prioritized" && @ != "hidden")'),
  topic_tags text[] not null default '{}'
    check (topic_tags <@ array['History & Archaeology','Science & Nature','World News','Literature',
                              'Technology','Everyday Culture','Geography']),
  created_at timestamptz not null default now(),
  next_delivery timestamptz,
  leased_until timestamptz,
  primary key (user_id,id)
);
create index tracks_due on pilar.tracks (next_delivery) where next_delivery is not null;

create table pilar.lessons (
  user_id pilar.account_id not null,
  id uuid not null default gen_random_uuid(),
  track_id uuid not null,
  day integer not null check (day > 0),
  date date not null,
  available_at timestamptz not null,
  cefr text not null check (cefr in ('A0','A1','A2','B1','B2','C1','C2')),
  connector_id text not null,
  superseded boolean not null default false,
  connector_source text not null,
  source_title text not null,
  source_url text not null check (source_url ~ '^https?://' or (source_url = '' and connector_id = 'custom')),
  content jsonb not null,
  primary key (user_id,id),
  foreign key (user_id,track_id) references pilar.tracks on delete cascade
);
create unique index lessons_current_day on pilar.lessons (user_id,track_id,day) where not superseded;
create unique index lessons_current_date on pilar.lessons (user_id,track_id,date) where not superseded;
create index lessons_versions on pilar.lessons (user_id,track_id,day desc,superseded);
create index lessons_released on pilar.lessons (user_id,available_at);

create table pilar.lesson_history (
  user_id pilar.account_id not null,
  lesson_id uuid not null,
  track_id uuid not null,
  date date not null,
  cefr text not null,
  connector_source text not null,
  comprehension_score smallint not null check (comprehension_score between 0 and 3),
  answers smallint[] not null check (cardinality(answers) = 3),
  missed_grammar text[] not null,
  writing text not null,
  shadowed boolean not null,
  completed_at timestamptz not null default now(),
  primary key (user_id,lesson_id),
  foreign key (user_id,lesson_id) references pilar.lessons on delete cascade
);
create index history_lookback on pilar.lesson_history (user_id,track_id,completed_at desc);

create table pilar.user_dictionary (
  user_id pilar.account_id not null,
  id uuid not null default gen_random_uuid(),
  lesson_id uuid not null,
  track_id uuid not null,
  connector_source text not null,
  word_surface text not null,
  lemma text not null,
  literal_translation text not null,
  contextual_translation text not null,
  morphology_note text not null,
  source_sentence text not null,
  cloze_sentence text not null,
  mastery_status text not null default 'new' check (mastery_status in ('new','learning','mastered')),
  created_at timestamptz not null default now(),
  primary key (user_id,id),
  foreign key (user_id,lesson_id) references pilar.lessons on delete cascade
);
create index dictionary_lesson on pilar.user_dictionary (user_id,lesson_id);
create index dictionary_recycle on pilar.user_dictionary (user_id,track_id,created_at desc)
  where mastery_status <> 'mastered';

-- Mirror src/model.ts for scheduling. Deliberate swaps can override topics, but cron cannot.
create function pilar.automatic_sources(preferences jsonb,tags text[])
returns text[] language sql immutable security invoker set search_path = '' as $$
  select array(
    select id from (values
      ('acropolis',array['History & Archaeology','Everyday Culture']),
      ('smithsonian',array['History & Archaeology','Everyday Culture','Science & Nature']),
      ('sciencedaily',array['Science & Nature','History & Archaeology','Technology']),
      ('bbc',array['World News','Science & Nature','Everyday Culture','Technology']),
      ('unesco',array['Geography','History & Archaeology','Everyday Culture']),
      ('gutenberg',array['Literature']),
      ('guardian',array['World News','Literature','Technology','Geography'])
    ) sources(id,topics)
    where preferences->>id is distinct from 'hidden' and (cardinality(tags)=0 or topics && tags)
  )
$$;

-- A track with all matching automatic sources muted waits until a source is enabled again.
create function pilar.claim_next_track()
returns setof pilar.tracks language sql security invoker set search_path = '' as $$
  with candidate as (
    select user_id,id from pilar.tracks
    where next_delivery <= now() + interval '20 minutes'
      and (leased_until is null or leased_until < now())
      and cardinality(pilar.automatic_sources(source_preferences,topic_tags)) > 0
    order by next_delivery
    limit 1 for update skip locked
  )
  update pilar.tracks t set leased_until = now() + interval '10 minutes'
  from candidate c where t.user_id = c.user_id and t.id = c.id returning t.*;
$$;

-- This update and publication lock the same track. If cron got here first, remove only
-- still-unreleased lessons from the muted connector and requeue the original delivery slot.
create function pilar.set_source_preferences(owner_id pilar.account_id, target_track uuid, preferences jsonb, tags text[])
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
      and (connector_id is null or connector_id <> all(pilar.automatic_sources(preferences,tags)))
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

-- Publication and swapping lock the same track so only one candidate can win.
create function pilar.publish_drum(owner_id pilar.account_id, edition jsonb, foundation jsonb default null,
                                    replacing_id uuid default null)
returns date language plpgsql security invoker set search_path = '' as $$
declare
  track pilar.tracks;
  delivery timestamptz;
  local_day date;
  tz text;
  n int := (edition->>'day')::int;
  source_id text := edition->>'connector_id';
  latest pilar.lessons;
begin
  if foundation is not null then
    insert into pilar.tracks (user_id, id, target_lang, baseline_cefr, known_langs, path_topic, goal_spec,
                               total_goal_days, architectural_order, cron_schedule, source_preferences, topic_tags)
    values (owner_id,(foundation->>'id')::uuid,foundation->>'target_lang',foundation->>'baseline_cefr',
            array(select jsonb_array_elements_text(foundation->'known_langs')),foundation->>'path_topic',
            foundation->>'goal_spec',(foundation->>'total_goal_days')::int,foundation->>'architectural_order',
            foundation->'cron_schedule',coalesce(foundation->'source_preferences','{}'::jsonb),
            array(select jsonb_array_elements_text(foundation->'topic_tags')));
  end if;
  select * into strict track from pilar.tracks
  where user_id = owner_id and id = (edition->>'track_id')::uuid for update;
  if source_id is null or track.source_preferences->>source_id = 'hidden'
    or (foundation is null and replacing_id is null and
        source_id <> all(pilar.automatic_sources(track.source_preferences,track.topic_tags))) then
    raise sqlstate 'PT409' using message = 'Source unavailable. Please choose another.';
  end if;
  tz := track.cron_schedule->>'timezone';
  if replacing_id is not null then
    -- Check again after synthesis in case a day rolled over or another tab swapped first.
    select * into latest from pilar.lessons
    where user_id = owner_id and track_id = track.id and not superseded and available_at <= clock_timestamp()
    order by day desc limit 1;
    if not found or latest.id <> replacing_id or n <> latest.day then
      raise sqlstate 'PT409' using message = 'This lesson has changed. Refresh your library.';
    end if;
    local_day := latest.date;
    delivery := latest.available_at;
    update pilar.lessons set superseded = true where user_id = owner_id and id = replacing_id;
  else
    delivery := case when foundation is null then track.next_delivery else now() end;
    local_day := (delivery at time zone tz)::date;
    if delivery is null or n > track.total_goal_days or n <> (
      select coalesce(max(day),0) + 1 from pilar.lessons
      where user_id = owner_id and track_id = track.id and not superseded) then
      raise sqlstate 'PT409' using message = 'This lesson has changed. Refresh your library.';
    end if;
  end if;
  insert into pilar.lessons(user_id,id,track_id,day,date,available_at,cefr,connector_id,connector_source,
                             source_title,source_url,content)
  values (owner_id,(edition->>'id')::uuid,track.id,n,local_day,delivery,edition->>'cefr',source_id,
          edition->>'connector_source',edition->>'source_title',edition->>'source_url',
          edition - array['id','track_id','day','date','cefr','connector_id','connector_source','source_title',
                          'source_url','superseded']);
  if replacing_id is null then
    update pilar.tracks set leased_until = null, next_delivery = case when n < track.total_goal_days then
      ((local_day + 1) + (track.cron_schedule->>'time')::time) at time zone tz
    end where user_id = owner_id and id = track.id;
  end if;
  return local_day;
end;
$$;

-- Functions are SECURITY INVOKER and run only under the server's database role.
revoke all on all functions in schema pilar from public;
revoke all on all tables in schema pilar from public;
revoke all on domain pilar.account_id from public;

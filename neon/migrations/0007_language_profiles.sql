-- Existing tracks keep their default profile. Existing saved words have no extra reading.
alter table pilar.tracks add column language_variant text;
alter table pilar.user_dictionary add column reading text;

-- Keep track creation and its first lesson atomic. The Worker checks the variant
-- against the language registry before calling the original publication routine.
create or replace function pilar.publish_drum(owner_id pilar.account_id, edition jsonb, foundation jsonb default null,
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
                               total_goal_days, architectural_order, cron_schedule, source_preferences, topic_tags,
                               language_variant)
    values (owner_id,(foundation->>'id')::uuid,foundation->>'target_lang',foundation->>'baseline_cefr',
            array(select jsonb_array_elements_text(foundation->'known_langs')),foundation->>'path_topic',
            foundation->>'goal_spec',(foundation->>'total_goal_days')::int,foundation->>'architectural_order',
            foundation->'cron_schedule',coalesce(foundation->'source_preferences','{}'::jsonb),
            array(select jsonb_array_elements_text(foundation->'topic_tags')),foundation->>'language_variant');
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

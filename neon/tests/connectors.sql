-- Local PGlite fixture only. All assertions run in a rolled-back transaction.
begin;
do $$
declare
  learner pilar.account_id := (select id from neon_auth."user" limit 1);
  course uuid := gen_random_uuid();
  first_id uuid := gen_random_uuid();
  swapped_id uuid := gen_random_uuid();
  pending_id uuid := gen_random_uuid();
  foundation jsonb := jsonb_build_object('id',course,'target_lang','ru','baseline_cefr','A1',
    'known_langs',array['en'],'path_topic','History & Archaeology','goal_spec','Read the news',
    'total_goal_days',2,'architectural_order','doric',
    'cron_schedule','{"time":"21:00","timezone":"America/Chicago","minutes":12}'::jsonb,
    'source_preferences','{"bbc":"prioritized"}'::jsonb,'topic_tags',array['World News']);
  original jsonb := jsonb_build_object('id',first_id,'track_id',course,'day',1,'cefr','A1',
    'connector_id','bbc','connector_source','BBC News','source_url','https://www.bbc.com/test','source_title','Test');
  swap jsonb := original || jsonb_build_object('id',swapped_id,'connector_id','custom',
    'connector_source','Custom source','source_url','',
    'sentence_translations','{"en":{"Hello":"Greeting"}}'::jsonb);
  pending jsonb := original || jsonb_build_object('id',pending_id,'day',2);
  response jsonb;
  first_date date;
  schedule timestamptz;
begin
  first_date := pilar.publish_drum(learner,original,foundation);
  select next_delivery into schedule from pilar.tracks where id = course;
  assert (select source_preferences->>'bbc' = 'prioritized' and topic_tags = array['World News']
          from pilar.tracks where id = course);
  insert into pilar.lesson_history(user_id,lesson_id,track_id,date,cefr,connector_source,
                                  comprehension_score,answers,missed_grammar,writing,shadowed)
    values(learner,first_id,course,first_date,'A1','BBC News',3,'{0,1,2}','{}','Example',true);
  insert into pilar.user_dictionary(user_id,lesson_id,track_id,connector_source,word_surface,lemma,
    literal_translation,contextual_translation,morphology_note,source_sentence,cloze_sentence)
    values(learner,first_id,course,'BBC News','Hello','Hello','Greeting','Greeting','Interjection','Hello','____');
  assert pilar.publish_drum(learner,swap,null,first_id) = first_date;
  assert (select next_delivery = schedule from pilar.tracks where id = course);
  assert (select superseded from pilar.lessons where id = first_id);
  assert (select content#>>'{sentence_translations,en,Hello}' = 'Greeting' from pilar.lessons where id = swapped_id);
  assert (select count(*) = 1 from pilar.lesson_history where lesson_id = first_id);
  assert (select count(*) = 1 from pilar.user_dictionary where lesson_id = first_id);
  begin
    perform pilar.publish_drum(learner,swap,null,first_id);
    raise exception 'A concurrent swap of a stale edition was accepted';
  exception when sqlstate 'PT409' then null; end;

  -- When generation wins the race, preferences must remove a queued hidden edition and restore its slot.
  perform pilar.publish_drum(learner,pending);
  assert (select next_delivery is null from pilar.tracks where id = course);
  response := pilar.set_source_preferences(learner,course,'{"bbc":"hidden"}',array['Literature']);
  assert response->'discarded' = jsonb_build_array(pending_id);
  assert (select next_delivery = schedule from pilar.tracks where id = course);
  assert not exists(select from pilar.lessons where id = pending_id);
  assert exists(select from pilar.lessons where id = first_id);

  -- If the preference wins instead, a stale candidate cannot be published.
  begin
    perform pilar.publish_drum(learner,pending);
    raise exception 'A hidden pending edition was accepted';
  exception when sqlstate 'PT409' then null; end;
  begin
    perform pilar.set_source_preferences(gen_random_uuid()::text::pilar.account_id,course,'{}','{}');
    raise exception 'Cross-account preference update was accepted';
  exception when sqlstate 'PT404' then null; end;
  update pilar.tracks set next_delivery=now()+interval '15 minutes' where id=course;
  perform pilar.set_source_preferences(learner,course,'{"gutenberg":"hidden","guardian":"hidden"}',array['Literature']);
  assert not exists(select from pilar.claim_next_track());
  begin
    perform pilar.publish_drum(learner,pending);
    raise exception 'A precomputed edition no longer matching the topic was accepted';
  exception when sqlstate 'PT409' then null; end;
  perform pilar.set_source_preferences(learner,course,(
    select jsonb_object_agg(id, 'hidden'::text) from unnest(pilar.automatic_sources('{}','{}')) as ids(id)
  ),'{}');
  assert not exists(select from pilar.claim_next_track());
  perform pilar.set_source_preferences(learner,course,'{"bbc_sport":"prioritized","espn":"hidden"}',array['Football']);
  update pilar.tracks set next_delivery=schedule where id=course;
  perform pilar.publish_drum(learner,pending || '{"connector_id":"bbc_sport","source_topic":"Football"}'::jsonb);
  response := pilar.set_source_preferences(learner,course,'{}',array['Tennis']);
  assert response->'discarded' = jsonb_build_array(pending_id);
  assert not exists(select from pilar.lessons where id = pending_id);
  update pilar.tracks set next_delivery=now()+interval '15 minutes' where id=course;
  perform pilar.set_source_preferences(learner,course,'{"bbc":"active"}',array['World News']);
  assert exists(select from pilar.claim_next_track() where id=course);
  assert not exists(select from pilar.claim_next_track());
  update pilar.tracks set next_delivery=schedule where id=course;
  perform pilar.publish_drum(learner,pending);
  update pilar.lessons set available_at=now() where id=pending_id;
  begin
    perform pilar.publish_drum(learner,original,null,swapped_id);
    raise exception 'An earlier day was swapped after the next day arrived';
  exception when sqlstate 'PT409' then null; end;
  assert (select count(*)=2 from pilar.lessons where track_id=course and not superseded);
end;
$$;

-- No non-owner has inherited privileges on the application schema or functions.
create role pilar_test_reader;
do $$
begin
  assert not has_schema_privilege('pilar_test_reader','pilar','USAGE');
  assert not has_table_privilege('pilar_test_reader','pilar.lessons','SELECT');
  assert not has_table_privilege('pilar_test_reader','pilar.generation_budget','UPDATE');
  assert not has_function_privilege('pilar_test_reader','pilar.reserve_service_generation(text)','EXECUTE');
  assert not has_function_privilege('pilar_test_reader','pilar.reserve_generation(pilar.account_id,boolean)','EXECUTE');
  assert not has_function_privilege('pilar_test_reader','pilar.try_reserve_generation(pilar.account_id,boolean,timestamptz)','EXECUTE');
  assert not has_function_privilege('pilar_test_reader','pilar.reserve_account_generation(pilar.account_id,boolean)','EXECUTE');
  assert not has_function_privilege('pilar_test_reader','pilar.lease_next_track()','EXECUTE');
  assert not has_function_privilege('pilar_test_reader','pilar.claim_next_track()','EXECUTE');
  assert not has_function_privilege('pilar_test_reader','pilar.publish_drum(pilar.account_id,jsonb,jsonb,uuid)','EXECUTE');
  assert not has_function_privilege('pilar_test_reader','pilar.set_source_preferences(pilar.account_id,uuid,jsonb,text[])','EXECUTE');
  assert not has_function_privilege('pilar_test_reader','pilar.set_delivery(pilar.account_id,uuid,boolean)','EXECUTE');
  assert not has_function_privilege('pilar_test_reader','pilar.publish_claimed_drum(pilar.account_id,jsonb,timestamptz)','EXECUTE');
end;
$$;
rollback;

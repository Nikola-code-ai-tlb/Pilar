import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { mockDatabase } from './mock.mjs'

test('pilot report counts learners once and measures returns only after a full week', async (t) => {
  const { db } = await mockDatabase(t, 'returning', true)
  const report = await readFile(new URL('../../scripts/pilot.sql', import.meta.url), 'utf8')
  const metrics = {
    new_learners_7d: 1,
    cohort_learners: 3,
    cohort_completed_first: 2,
    cohort_returned: 1,
    active_learners_7d: 2,
    completed_editions_7d: 3,
    audio_pairs_released_7d: 2,
    overdue_tracks: 1,
  }
  assert.deepEqual((await db.query(report)).rows, [
    Object.fromEntries(Object.keys(metrics).map((k) => [k, 0])),
  ])
  await db.exec(`
    set time zone 'UTC';
    insert into neon_auth."user" values ('late'), ('idle'), ('new');
    insert into pilar.tracks (user_id, target_lang, baseline_cefr, known_langs, path_topic, goal_spec,
      total_goal_days, architectural_order, cron_schedule, created_at, next_delivery)
    select learner, 'ru', 'A2', '{en}', 'World News', course, 60, 'doric',
      '{"time":"10:00","timezone":"UTC","minutes":12}', now() - age * interval '1 day',
      case when course in ('a','b') then now() - interval '1 hour' end
    from (values ('returning','a',10), ('returning','second',1), ('late','b',10),
      ('idle','c',10), ('new','d',1)) f(learner,course,age);
    update pilar.tracks set topic_tags = '{Literature}', source_preferences = '{"gutenberg":"hidden","guardian":"hidden"}'
      where goal_spec = 'b';

    insert into pilar.lessons (user_id, track_id, day, date, available_at, cefr, connector_id,
      connector_source, source_title, source_url, content, superseded)
    select user_id, id, n, created_at::date + n - 1, created_at + (n - 1) * interval '1 day',
      'A2', 'bbc', 'BBC', 'News', 'https://example.org', '{"audio":{"native":{},"slow":{}}}', archived
    from pilar.tracks join (values ('a',1,true), ('a',1,false), ('a',2,false),
      ('b',1,false), ('b',9,false), ('d',1,true), ('d',1,false), ('d',2,false)) f(course,n,archived)
      on goal_spec = course;
    update pilar.lessons set available_at = now() + interval '1 hour' where user_id = 'new' and day = 2;
    update pilar.lessons set content = '{}' where user_id = 'late' and day = 9;

    insert into pilar.lesson_history (user_id, lesson_id, track_id, date, cefr, connector_source,
      comprehension_score, answers, missed_grammar, writing, shadowed, completed_at)
    select user_id, id, track_id, date, cefr, connector_source, 3, '{0,0,0}', '{}', '', true, available_at
    from pilar.lessons where available_at <= now();
    begin read only;
  `)
  assert.deepEqual((await db.query(report)).rows, [metrics])
  await db.exec('rollback')
})

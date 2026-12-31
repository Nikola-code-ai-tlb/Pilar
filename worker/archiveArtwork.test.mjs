import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { mockDatabase } from '../neon/tests/mock.mjs'
import { artworkKey, legacyArtworkKey } from './artwork.ts'
import { Account, claim } from './database.ts'
import worker from './index.ts'

test('a missing cover is queued with its new edition across all publication paths', async (t) => {
  const env = await mockDatabase(t)
  const { db, user } = env
  const account = new Account(env, user)
  const track = {
    id: crypto.randomUUID(),
    target_lang: 'es',
    baseline_cefr: 'A2',
    known_langs: ['en'],
    path_topic: 'Football',
    topic_tags: ['Football'],
    source_preferences: {},
    goal_spec: 'Read sports news',
    total_goal_days: 3,
    architectural_order: 'doric',
    cron_schedule: { time: '11:00', timezone: 'UTC', minutes: 3 },
  }
  const draft = () => ({
    id: crypto.randomUUID(),
    track_id: track.id,
    day: 1,
    cefr: 'A2',
    title: 'El partido',
    translation: 'The match',
    connector_id: 'bbc_sport',
    connector_source: 'BBC Sport',
    source_title: 'A report',
    source_url: 'https://www.bbc.com/sport/example',
    paragraphs: [{ text: 'El equipo gana.' }],
  })
  const daily = await account.publish(draft(), track)
  const extra = await account.publishExtra({ ...draft(), artwork: null }, daily.id)
  const swap = await account.publish(draft(), undefined, daily.id)
  // A stale swap cannot leave a job behind, nor can an approved illustration.
  await assert.rejects(account.publish(draft(), undefined, daily.id), { status: 409 })
  await account.publishExtra({ ...draft(), artwork: 'reference' }, swap.id)
  await account.publishExtra({ ...draft(), artwork: 'subject' }, swap.id)
  await db.exec(`
    update pilar.lessons set date = date - 1;
    update pilar.tracks set next_delivery = now() + interval '15 minutes';
  `)
  const { lease } = await claim(env)
  const next = await account.publish({ ...draft(), day: 2 }, undefined, undefined, lease)
  const pending = await db.query(`
    select q.user_id, q.lesson_id, q.image_url, q.attempts, l.content ? 'artwork' as marker
    from pilar.archive_artwork q join pilar.lessons l on (l.user_id,l.id)=(q.user_id,q.lesson_id)
    order by lesson_id`)
  assert.deepEqual(
    pending.rows,
    [daily.id, extra.id, swap.id, next.id].sort().map((lesson_id) => ({
      user_id: user,
      lesson_id,
      image_url: null,
      attempts: 0,
      marker: false,
    })),
  )
  // No re-download on unchanged polls. A completed cover is detectable even
  // when the number of released lessons stays constant.
  assert.equal(await account.state('5', '2'), null)
  assert.equal(await account.state('5'), null)
  const image = await readFile('public/heroes/football.webp')
  const stored = []
  let verdict = 'DRAWING'
  let renders = 0
  const retry = () =>
    worker.scheduled(
      {},
      {
        DATABASE_URL: env.DATABASE_URL,
        AUDIO: { put: async (key) => stored.push(key) },
        IMAGES: { info: async () => ({ width: 1024, height: 448, format: 'image/webp' }) },
        AI: {
          run: async (_, { messages }) => {
            if (messages)
              return {
                choices: [
                  {
                    message: {
                      content: messages[0].content.startsWith('Review the finished')
                        ? verdict
                        : 'SKIP | A football on the field',
                    },
                  },
                ],
              }
            renders++
            return { image: image.toString('base64') }
          },
        },
      },
    )
  await retry()
  assert.equal(renders, 3)
  assert.deepEqual(stored, [])
  assert.equal(await account.state('5', '2'), null)
  verdict = 'PASS'
  await retry()
  assert.equal(renders, 3)
  await db.exec('update pilar.archive_artwork set retry_at=now()')
  await retry()
  assert.equal(renders, 6)
  assert.deepEqual(stored.sort(), [daily, extra, swap].map((l) => artworkKey(user, l.id)).sort())
  assert.deepEqual((await db.query('select lesson_id,attempts from pilar.archive_artwork')).rows, [
    { lesson_id: next.id, attempts: 0 },
  ])
  const updated = await account.state('5', '2')
  assert.equal(updated.lessons.find((l) => l.id === extra.id).artwork, 'subject')
  assert.equal(await account.state('5', '5'), null)
  assert.equal(await new Account(env, crypto.randomUUID()).state('0', '0'), null)
  assert.equal((await db.query('select * from pilar.generation_usage')).rows.length, 0)
})

test('cron fills queued archive covers once, limits retries and preserves the library', async (t) => {
  const { db, user, DATABASE_URL } = await mockDatabase(t)
  const track = crypto.randomUUID()
  await db.query(
    `insert into pilar.tracks (user_id,id,target_lang,baseline_cefr,known_langs,path_topic,goal_spec,
      total_goal_days,architectural_order,cron_schedule,next_delivery)
    values ($1,$2,'es','A2','{en}','Football','Read reports',30,'doric',
      '{"time":"11:00","timezone":"UTC","minutes":3}',now()+interval '1 day')`,
    [user, track],
  )
  const ids = {}
  for (const [i, title] of [
    'Photo',
    'Extra',
    'Retry',
    'Existing',
    'Future',
    'Unqueued',
    'Old photo',
    'Old drawing',
    'Rejected reference',
  ].entries()) {
    const id = (ids[title] = crypto.randomUUID())
    const content = {
      title,
      translation: 'Translation',
      words: [{ word_surface: 'gol' }],
      audio: { native: { starts: [0], url: '/recording' } },
      ...(title === 'Extra' && { extra: true }),
      paragraphs: [{ text: 'A player with a ball.' }],
      ...(title === 'Existing' && { artwork: 'subject' }),
      ...(title === 'Rejected reference' && { artwork: 'reference' }),
      ...(title === 'Old photo' && { artwork: 'publisher' }),
      ...(title === 'Old drawing' && { artwork: 'generated' }),
    }
    await db.query(
      `insert into pilar.lessons (user_id,id,track_id,day,date,available_at,cefr,connector_id,
        connector_source,source_title,source_url,superseded,content)
      values ($1,$2,$3,$4,current_date + $4::int,now() + $5::interval,'A2',$6,'Source',
        'Private source title','https://www.bbc.com/sport/example',$7,$8)`,
      [
        user,
        id,
        track,
        i + 1,
        title === 'Future' ? '1 day' : '-1 day',
        title === 'Extra' ? 'custom' : 'bbc_sport',
        title === 'Extra' || title === 'Photo',
        JSON.stringify(content),
      ],
    )
    if (title !== 'Unqueued')
      await db.query('insert into pilar.archive_artwork(user_id,lesson_id,image_url) values ($1,$2,$3)', [
        user,
        id,
        ['Photo', 'Extra'].includes(title) ? 'https://ichef.bbci.co.uk/cover.webp' : null,
      ])
  }
  await db.query(
    `insert into pilar.lesson_history(user_id,lesson_id,track_id,date,cefr,connector_source,
    comprehension_score,answers,missed_grammar,writing,shadowed,review)
    values ($1,$2,$3,current_date,'A2','Source',3,'{0,1,2}','{}','Un gol.',true,'{"reading":"Good"}')`,
    [user, ids.Photo, track],
  )
  await db.query('insert into pilar.generation_usage values ($1,current_date,5)', [user])
  const snapshot = async () =>
    (
      await db.query(`
    select (select jsonb_agg(l order by day) from pilar.lessons l) lessons,
      (select to_jsonb(t) from pilar.tracks t) track,
      (select to_jsonb(h) from pilar.lesson_history h) history,
      (select to_jsonb(u) from pilar.generation_usage u) usage`)
    ).rows[0]
  const expected = await snapshot()
  expected.lessons[0].content.artwork = 'reference'
  expected.lessons[1].content.artwork = 'subject'
  expected.lessons[6].content.artwork = 'reference'
  expected.lessons[7].content.artwork = 'subject'
  expected.lessons[8].content.artwork = 'subject'
  const image = await readFile('public/heroes/football.webp')
  const prompts = []
  const saved = []
  const removed = [],
    lookedUp = []
  const env = {
    DATABASE_URL,
    AUDIO: {
      put: async (key) => saved.push(key),
      get: async (key) => {
        lookedUp.push(key)
        return {
          size: image.length,
          body: new Response(image).body,
          httpMetadata: { contentType: 'image/webp' },
        }
      },
      delete: async (key) => removed.push(key),
    },
    IMAGES: {
      info: async () => ({ width: 1024, height: 448, format: 'image/webp' }),
      input: () => ({
        transform: () => ({
          output: async () => ({
            response: () => new Response(Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(520)])),
          }),
        }),
      }),
    },
    AI: {
      run: async (_, { multipart, messages }) => {
        if (messages?.[0].content.startsWith('Review the finished'))
          return { choices: [{ message: { content: 'PASS' } }] }
        if (messages)
          return {
            choices: [
              { message: { content: 'MATCH | ' + JSON.parse(messages[1].content[0].text).title + ' scene' } },
            ],
          }
        const form = await new Response(multipart.body, {
          headers: { 'content-type': multipart.contentType },
        }).formData()
        const prompt = form.get('prompt')
        prompts.push(prompt)
        return { image: prompt.includes('Retry') ? 'invalid' : image.toString('base64') }
      },
    },
  }
  globalThis.HTMLRewriter = class {}
  t.after(() => {
    delete globalThis.HTMLRewriter
  })
  const fetchImage = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(image, { headers: { 'Content-Type': 'image/webp' } }),
  )
  const tick = () => worker.scheduled({}, env)
  const queue = async () =>
    (
      await db.query(`select l.content->>'title' as title,q.attempts
    from pilar.archive_artwork q join pilar.lessons l on (l.user_id,l.id)=(q.user_id,q.lesson_id)
    order by title`)
    ).rows
  await tick()
  assert.deepEqual(await snapshot(), expected)
  const waiting = [
    { title: 'Existing', attempts: 0 },
    { title: 'Future', attempts: 0 },
    { title: 'Retry', attempts: 1 },
  ]
  assert.deepEqual(await queue(), waiting)
  await tick()
  assert.deepEqual(await queue(), waiting)
  for (let i = 0; i < 3; i++) {
    await db.query('update pilar.archive_artwork set retry_at=now() where lesson_id=$1', [ids.Retry])
    await tick()
  }
  waiting[2].attempts = 3
  assert.deepEqual(await queue(), waiting)
  assert.deepEqual(await snapshot(), expected)
  assert.equal(fetchImage.mock.callCount(), 1)
  assert.equal(prompts.filter((s) => s.includes('Retry')).length, 3)
  assert.equal(prompts.filter((s) => s.includes('Extra')).length, 1)
  assert.deepEqual(lookedUp, [legacyArtworkKey(user, ids['Old photo'])])
  assert.deepEqual(
    removed.sort(),
    [ids['Old photo'], ids['Old drawing']].map((id) => legacyArtworkKey(user, id)).sort(),
  )
  assert.deepEqual(
    saved.sort(),
    [ids.Photo, ids.Extra, ids['Old photo'], ids['Old drawing'], ids['Rejected reference']]
      .map((id) => artworkKey(user, id))
      .sort(),
  )
  await db.query('delete from pilar.lessons where id=$1', [ids.Retry])
  assert.deepEqual(await queue(), waiting.slice(0, 2))
})

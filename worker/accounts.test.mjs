import test from 'node:test'
import assert from 'node:assert/strict'
import { mockDatabase } from '../neon/tests/mock.mjs'
import { cleanAudio, deletion, requireVerified } from './accounts.ts'

for (const textIds of [true, false]) {
  test(
    'only verified accounts can access data and only removed accounts lose audio (' +
      (textIds ? 'text' : 'uuid') +
      ')',
    async (t) => {
      const env = await mockDatabase(t, crypto.randomUUID(), textIds)
      const { db, user } = env
      const other = crypto.randomUUID()
      const forbidden = { status: 403 }
      await assert.rejects(requireVerified(env, other), forbidden)
      await db.query('insert into neon_auth."user" values ($1, false, false)', [other])
      await assert.rejects(requireVerified(env, other), forbidden)
      await db.query('update neon_auth."user" set "emailVerified" = true, banned = true where id = $1', [
        other,
      ])
      await assert.rejects(requireVerified(env, other), forbidden)
      await requireVerified(env, user)

      const queue = async () => (await db.query('select user_id, attempts from pilar.audio_cleanup')).rows
      const retry = () => db.exec('update pilar.audio_cleanup set retry_at=now()')
      assert.deepEqual(await deletion(env, user, 'request'), { pending: true })
      await deletion(env, user, 'request')
      assert.deepEqual(await deletion(env, other, 'status'), { pending: false })
      await deletion(env, other, 'cancel')
      assert.deepEqual(await deletion(env, user, 'status'), { pending: true })
      await deletion(env, user, 'cancel')
      assert.deepEqual(await deletion(env, user, 'status'), { pending: false })
      assert.deepEqual(await queue(), [])
      // Even a spurious queue entry cannot claim a live account's prefix.
      await db.query('insert into pilar.audio_cleanup(user_id,retry_at) values ($1, now())', [other])
      await cleanAudio(env)
      assert.deepEqual(await queue(), [{ user_id: other, attempts: 0 }])
      await db.exec('delete from pilar.audio_cleanup')
      await deletion(env, user, 'request')
      await db.query('select pilar.reserve_generation($1,false)', [user])
      await db.query('delete from neon_auth."user" where id=$1', [user])
      await assert.rejects(requireVerified(env, user), forbidden)
      assert.deepEqual(await deletion(env, user, 'status'), { pending: false })
      await cleanAudio(env)
      assert.deepEqual(await queue(), [{ user_id: user, attempts: 0 }])
      await retry()
      const prefix = user + '/'
      const deleted = []
      env.AUDIO = {
        list: async () => ({ objects: [{ key: other + '/file' }], truncated: false }),
        delete: async (keys) => deleted.push(...keys),
      }
      await assert.rejects(cleanAudio(env), /invalid_audio_key/)
      assert.deepEqual(deleted, [])
      assert.deepEqual(await queue(), [{ user_id: user, attempts: 1 }])
      let page = 0
      env.AUDIO.list = async (options) => {
        assert.deepEqual(options, { prefix, limit: 500 })
        return { objects: [{ key: prefix + ++page }], truncated: page === 1 }
      }
      await cleanAudio(env)
      assert.deepEqual(deleted, [])
      await retry()
      await cleanAudio(env)
      assert.equal((await queue())[0].attempts, 2)
      await retry()
      await cleanAudio(env)
      assert.deepEqual(deleted, [prefix + '1', prefix + '2'])
      assert.deepEqual(await queue(), [])
    },
  )
}

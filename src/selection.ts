import { connectors, type ConnectorId, type SourceOptions, type Track } from './model.ts'

/** Weighted draws without replacement give fallbacks the same preference rules.
 * A chosen topic filters, the track's path boosts relevant publishers, and a
 * deliberate one-off choice can override topics but never a hidden source.
 */
export function orderedConnectors(track: Track, options: SourceOptions = {}, random = Math.random) {
  const forced = options.custom ? 'custom' : options.connector_id
  const tags = track.topic_tags ?? []
  const pool: { id: ConnectorId; weight: number }[] = []
  for (const { id, tags: categories } of connectors) {
    const status = track.source_preferences?.[id]
    if (status === 'hidden') continue
    if (forced) {
      if (id === forced) return [id]
      continue
    }
    if (id === 'custom') continue
    const matches = categories.filter((tag) => tags.includes(tag)).length
    if (tags.length && !matches) continue
    const path = categories.some((tag) => tag === track.path_topic)
    const weight = (status === 'prioritized' ? 5 : 1) * (path ? 3 : 1) * Math.max(1, matches)
    pool.push({ id, weight })
  }
  const ordered: ConnectorId[] = []
  while (pool.length) {
    let draw = random() * pool.reduce((sum, item) => sum + item.weight, 0)
    let index = 0
    while (index < pool.length - 1 && draw >= pool[index].weight) draw -= pool[index++].weight
    ordered.push(pool.splice(index, 1)[0].id)
  }
  const current = options.replace
  const oldId = current?.connector_id ?? connectors.find((c) => c.title === current?.connector_source)?.id
  if (oldId && ordered.includes(oldId)) ordered.push(...ordered.splice(ordered.indexOf(oldId), 1))
  return ordered
}
